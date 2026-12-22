"use strict";

// storage/sqlite-store.ts — owner of `index.sqlite` (§2.1 "Unified
// domain-blind SQLite DB and the binary companion index.csr.bin"). One open
// `DatabaseSync` per process: opening, PRAGMA (§2.1), applying the DDL schema, the
// transaction and operations over all eleven tables — exactly per the DDL columns, without
// domain logic. The file is domain-blind: no product name.
//
// Table rows are returned raw: BLOB columns are `Uint8Array`, INTEGER is
// `number` (BIGINT outside the JS range is not returned by `node:sqlite` — see the report).

import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { isStopKey } from "@md-code/utils/csr";
import { blake2b64 } from "@md-code/utils/hash/layer-hash";

import { SCHEMA_SQL } from "./schema.sql";

/**
 * One query's rows, typed by the caller: the driver's `get()`/`all()` return
 * `Record<string, SQLOutputValue>` rows; the SELECT enumerates the columns, so
 * the agreement "these columns exist and they have these types" is typed here
 * once. `queryRow`/`queryRows` carry the driver's row through the intersection
 * with the caller's shape — the cast lives at one boundary, the shape is exact.
 */
type DriverRow = Record<string, string | number | bigint | Uint8Array | null>;
type RowShape<X> = (X & DriverRow) | undefined;

/** A prepared statement with its parameters — what `db.prepare(sql)` returns. */
type Prepared = {
	readonly get: (...params: unknown[]) => DriverRow | undefined;
	readonly all: (...params: unknown[]) => DriverRow[];
	readonly run: (...params: unknown[]) => unknown;
};

function queryRow<X>(statement: Prepared, ...params: unknown[]): X | undefined {
	return statement.get(...params) as RowShape<X>;
}

function queryRows<X>(statement: Prepared, ...params: unknown[]): X[] {
	return statement.all(...params) as (X & DriverRow)[];
}

/**
 * One prepared statement per `(connection, SQL)`: Stream 1 reads and per-pair
 * cache lookups run millions of times, so preparing the same SQL again per call
 * is pure overhead. The cache lives with the connection (WeakMap) — no state
 * outlives the database it belongs to.
 */
const statementsByDb = new WeakMap<DatabaseSync, Map<string, Prepared>>();

function prepared(db: DatabaseSync, sql: string): Prepared {
	let bySql = statementsByDb.get(db);
	if (bySql === undefined) {
		bySql = new Map<string, Prepared>();
		statementsByDb.set(db, bySql);
	}
	const existing = bySql.get(sql);
	if (existing !== undefined) return existing;
	const statement = db.prepare(sql) as unknown as Prepared;
	bySql.set(sql, statement);
	return statement;
}

/** An AUTOINCREMENT identifier: our tables fit in the `number` range. */
function toId(lastInsertRowid: number | bigint): number {
	return typeof lastInsertRowid === "bigint" ? Number(lastInsertRowid) : lastInsertRowid;
}

/** `last_insert_rowid()` of the current row — for the upsert branches where no insert happened. */
function rowid(db: DatabaseSync): number {
	const result = queryRow<{ id: number | bigint }>(db.prepare("SELECT last_insert_rowid() AS id"));
	if (!result) throw new Error("rowid: last_insert_rowid() returned an empty result");
	return toId(result.id);
}

/** Input to `openSqliteStore`: the DB path and the §2.1 cache parameters. */
export interface SqliteStoreOptions {
	/** Path to the `index.sqlite` file. */
	readonly dbPath: string;
	/**
	 * `mmap_size` (§2.1): 64 MB at a container budget > 2 GB, 0 at ≤ 2 GB.
	 * Passed by the caller — storage does not know the CI/CD budget.
	 */
	readonly mmapBytes: number;
	/**
	 * `cache_size` (§2.1) in KiB: -64000 for the writer, -32000 for readonly workers.
	 */
	readonly cacheSizeKib: number;
}

/** `run_meta` key holding the fingerprint of the DDL that built the cache. */
export const SCHEMA_HASH_KEY = "schema_hash";

/** The fingerprint of the current DDL: a changed `SCHEMA_SQL` means an incompatible cache. */
const SCHEMA_HASH = String(blake2b64(SCHEMA_SQL));

const applyPragmas = (db: DatabaseSync, options: SqliteStoreOptions): void => {
	db.exec("PRAGMA journal_mode = WAL;");
	db.exec("PRAGMA synchronous = NORMAL;");
	db.exec("PRAGMA busy_timeout = 5000;");
	db.exec("PRAGMA temp_store = MEMORY;");
	db.exec(`PRAGMA cache_size = ${options.cacheSizeKib};`);
	db.exec(`PRAGMA mmap_size = ${options.mmapBytes};`);
};

const tableCountOf = (db: DatabaseSync): number => {
	const row = db
		.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
		.get() as { readonly count: number } | undefined;
	return row?.count ?? 0;
};

const storedSchemaHashOf = (db: DatabaseSync): string | null => {
	try {
		const row = db.prepare("SELECT value FROM run_meta WHERE key = ?").get(SCHEMA_HASH_KEY) as
			| { readonly value?: unknown }
			| undefined;
		return typeof row?.value === "string" ? row.value : null;
	} catch {
		return null;
	}
};

/** Remove the SQLite files of the cache (`dbPath` and its WAL/SHM/journal siblings). */
const removeDatabaseFiles = (dbPath: string): void => {
	for (const path of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, `${dbPath}-journal`]) {
		rmSync(path, { force: true });
	}
};

/**
 * Open (or create) `index.sqlite`, apply the §2.1 PRAGMA and the DDL schema.
 *
 * The order is mandatory: `journal_mode = WAL` before the rest, the schema after PRAGMA.
 * A cache whose `run_meta['schema_hash']` differs from the fingerprint of the current DDL
 * (an older schema — e.g. `edges` without `dst_file_id`) is removed and rebuilt inside
 * the plugin's own cache directory instead of failing every run.
 */
export function openSqliteStore(options: SqliteStoreOptions): DatabaseSync {
	// The cache directory (`<root>/node_modules/.cache/md-code/`) may not exist on a
	// cold run: create it before SQLite opens the file.
	mkdirSync(dirname(options.dbPath), { recursive: true });
	let db = new DatabaseSync(options.dbPath);
	if (tableCountOf(db) > 0 && storedSchemaHashOf(db) !== SCHEMA_HASH) {
		db.close();
		removeDatabaseFiles(options.dbPath);
		db = new DatabaseSync(options.dbPath);
	}
	applyPragmas(db, options);
	db.exec(SCHEMA_SQL);
	setRunMeta(db, SCHEMA_HASH_KEY, SCHEMA_HASH);
	return db;
}

/**
 * Run `work` inside one transaction: on exception — rollback and rethrow
 * the error; the batch's result is written fully or not at all (§2.3, step 4).
 */
export function withTransaction<T>(db: DatabaseSync, work: () => T): T {
	db.exec("BEGIN IMMEDIATE;");
	try {
		const result = work();
		db.exec("COMMIT;");
		return result;
	} catch (error) {
		db.exec("ROLLBACK;");
		throw error;
	}
}

// ==== run_meta (service) ====

/** Read a run label. */
export function getRunMeta(db: DatabaseSync, key: string): string | null {
	const row = queryRow<{ value: string }>(db.prepare("SELECT value FROM run_meta WHERE key = ?"), key);
	return row ? row.value : null;
}

/** Write a run label (upsert by `key`). */
export function setRunMeta(db: DatabaseSync, key: string, value: string): void {
	db
		.prepare("INSERT INTO run_meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
		.run(key, value);
}

/** All run labels, sorted by key. */
export function allRunMeta(db: DatabaseSync): Array<{ key: string; value: string }> {
	return queryRows<{ key: string; value: string }>(db.prepare("SELECT key, value FROM run_meta ORDER BY key"));
}

// ==== namespaces (A. Reference tables) ====

/**
 * Create a namespace or return the identifier of an existing one, if there is one.
 *
 * `ON CONFLICT` + `DO UPDATE SET name = excluded.name` — a no-op on repeat;
 * the identifier is read with a query after the write, so it is the same for both branches.
 */
export function createNamespace(db: DatabaseSync, name: string): number {
	db.prepare("INSERT INTO namespaces(name) VALUES (?) ON CONFLICT(name) DO UPDATE SET name = excluded.name").run(name);
	const existing = queryRow<{ namespace_id: number }>(db.prepare("SELECT namespace_id FROM namespaces WHERE name = ?"), name);
	if (!existing) throw new Error(`createNamespace: the namespaces row was not found after the write (name=${name})`);
	return existing.namespace_id;
}

/** Namespace by name. */
export function getNamespace(db: DatabaseSync, name: string): { namespace_id: number; name: string } | null {
	return (
		queryRow<{ namespace_id: number; name: string }>(db.prepare("SELECT namespace_id, name FROM namespaces WHERE name = ?"), name) ?? null
	);
}

/** All namespaces. */
export function allNamespaces(db: DatabaseSync): Array<{ namespace_id: number; name: string }> {
	return queryRows<{ namespace_id: number; name: string }>(db.prepare("SELECT namespace_id, name FROM namespaces ORDER BY namespace_id"));
}

// ==== layer_versions (A. Reference tables) ====

/** Layer hash vectors per namespace. L1 (normalization) is shared: its one hash per run lives in `run_meta`, not here. */
export interface LayerVersionRow {
	readonly namespace_id: number;
	readonly l2_index_hash: Uint8Array;
	readonly l3_match_hash: Uint8Array;
	readonly l4_policy_hash: Uint8Array;
	readonly df_epoch: number;
}



/**
 * Write (or replace) the per-namespace layer hashes (L2, L3, L4) and the DF epoch.
 * The cache rows of every replaced generation go in the same transaction: a
 * namespace keeps at most one `l3_match_hash` in `match_cache` and one
 * `l4_policy_hash` in `verdicts_cache`.
 */
export function upsertLayerVersions(db: DatabaseSync, row: LayerVersionRow): void {
	withTransaction(db, () => {
		db
			.prepare(
				`INSERT INTO layer_versions(namespace_id, l2_index_hash, l3_match_hash, l4_policy_hash, df_epoch)
				 VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT(namespace_id) DO UPDATE SET
				   l2_index_hash = excluded.l2_index_hash,
				   l3_match_hash = excluded.l3_match_hash,
				   l4_policy_hash = excluded.l4_policy_hash,
				   df_epoch = excluded.df_epoch`,
			)
			.run(row.namespace_id, row.l2_index_hash, row.l3_match_hash, row.l4_policy_hash, row.df_epoch);
		db
			.prepare("DELETE FROM match_cache WHERE namespace_id = ? AND l3_match_hash <> ?")
			.run(row.namespace_id, row.l3_match_hash);
		db
			.prepare("DELETE FROM verdicts_cache WHERE namespace_id = ? AND l4_policy_hash <> ?")
			.run(row.namespace_id, row.l4_policy_hash);
	});
}

/** The layer hash vectors of a namespace (or `null`). */
export function getLayerVersions(db: DatabaseSync, namespaceId: number): LayerVersionRow | null {
	return (
		queryRow<LayerVersionRow>(
			db.prepare("SELECT namespace_id, l2_index_hash, l3_match_hash, l4_policy_hash, df_epoch FROM layer_versions WHERE namespace_id = ?"),
			namespaceId,
		) ?? null
	);
}

// ==== files (A. Reference tables) ====

/** File: canonical key and hashes — "whether it changed". */
export interface FileRow {
	readonly file_id: number;
	readonly canonical_key: string;
	readonly mtime_ms: number;
	readonly size_bytes: number;
	readonly content_hash: Uint8Array;
	readonly exported_api_hash: Uint8Array;
	readonly dts_stub: Uint8Array | null;
}

/** Write a file (upsert by `canonical_key`) and return its `file_id`. */
export function upsertFile(db: DatabaseSync, row: Omit<FileRow, "file_id">): number {
	db
		.prepare(
			`INSERT INTO files(canonical_key, mtime_ms, size_bytes, content_hash, exported_api_hash, dts_stub)
			 VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT(canonical_key) DO UPDATE SET
			   mtime_ms = excluded.mtime_ms,
			   size_bytes = excluded.size_bytes,
			   content_hash = excluded.content_hash,
			   exported_api_hash = excluded.exported_api_hash,
			   dts_stub = excluded.dts_stub`,
		)
		.run(row.canonical_key, row.mtime_ms, row.size_bytes, row.content_hash, row.exported_api_hash, row.dts_stub);
	const existing = queryRow<{ file_id: number }>(db.prepare("SELECT file_id FROM files WHERE canonical_key = ?"), row.canonical_key);
	return existing ? existing.file_id : rowid(db);
}

/** File by `file_id`. */
export function getFile(db: DatabaseSync, fileId: number): FileRow | null {
	return (
		queryRow<FileRow>(
			db.prepare(
				"SELECT file_id, canonical_key, mtime_ms, size_bytes, content_hash, exported_api_hash, dts_stub FROM files WHERE file_id = ?",
			),
			fileId,
		) ?? null
	);
}

/** File by canonical key. */
export function getFileByKey(db: DatabaseSync, canonicalKey: string): FileRow | null {
	return (
		queryRow<FileRow>(
			db.prepare(
				"SELECT file_id, canonical_key, mtime_ms, size_bytes, content_hash, exported_api_hash, dts_stub FROM files WHERE canonical_key = ?",
			),
			canonicalKey,
		) ?? null
	);
}

// ==== records (B. Stream 1) ====

/** The descriptor of a Stream 1 record. */
export interface RecordRow {
	readonly record_id: number;
	readonly namespace_id: number;
	readonly file_id: number;
	readonly parent_record_id: number | null;
	readonly local_key: string;
	readonly kind_code: number;
	readonly name: string;
	readonly line_start: number;
	readonly line_end: number;
	readonly size_metric: number;
	readonly form_hash: Uint8Array;
}

/** Write a record and return its `record_id`. */
export function insertRecord(db: DatabaseSync, row: Omit<RecordRow, "record_id">): number {
	const result = db
		.prepare(
			`INSERT INTO records(namespace_id, file_id, parent_record_id, local_key, kind_code, name, line_start, line_end, size_metric, form_hash)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		)
		.run(
			row.namespace_id,
			row.file_id,
			row.parent_record_id,
			row.local_key,
			row.kind_code,
			row.name,
			row.line_start,
			row.line_end,
			row.size_metric,
			row.form_hash,
		);
	return toId(result.lastInsertRowid);
}

/** Record by `record_id`. */
export function getRecord(db: DatabaseSync, recordId: number): RecordRow | null {
	return (
		queryRow<RecordRow>(
			db.prepare(
				"SELECT record_id, namespace_id, file_id, parent_record_id, local_key, kind_code, name, line_start, line_end, size_metric, form_hash FROM records WHERE record_id = ?",
			),
			recordId,
		) ?? null
	);
}

/** All records of a file. */
export function recordsByFile(db: DatabaseSync, fileId: number): RecordRow[] {
	return queryRows<RecordRow>(
		db.prepare(
			"SELECT record_id, namespace_id, file_id, parent_record_id, local_key, kind_code, name, line_start, line_end, size_metric, form_hash FROM records WHERE file_id = ? ORDER BY record_id",
		),
		fileId,
	);
}

/** The form hash of a record: 8 bytes, big-endian, as `record_blobs.form_hash` stores it. */
function formHashOf(row: { readonly form_hash: Uint8Array }): bigint {
	const bytes = row.form_hash;
	let value = 0n;
	for (const byte of bytes) {
		value = (value << 8n) | BigInt(byte);
	}
	return value;
}

/** Every record of the namespace with its metadata: file, form hash, parent record, name and span. */
export function recordMetaOfNamespace(
	db: DatabaseSync,
	namespaceId: number,
): ReadonlyMap<
	number,
	{
		readonly fileId: number;
		readonly fileKey: string;
		readonly parentRecordId: number | null;
		readonly formHash: bigint;
		readonly name: string;
		readonly lineStart: number;
		readonly lineEnd: number;
	}
> {
	const rows = queryRows<{
		record_id: number;
		file_id: number;
		canonical_key: string;
		parent_record_id: number | null;
		form_hash: Uint8Array;
		name: string;
		line_start: number;
		line_end: number;
	}>(
		db.prepare(
			"SELECT r.record_id, r.file_id, f.canonical_key, r.parent_record_id, r.form_hash, r.name, r.line_start, r.line_end FROM records r JOIN files f ON f.file_id = r.file_id WHERE r.namespace_id = ?",
		),
		namespaceId,
	);
	const map = new Map<
		number,
		{
			fileId: number;
			fileKey: string;
			parentRecordId: number | null;
			formHash: bigint;
			name: string;
			lineStart: number;
			lineEnd: number;
		}
	>();
	for (const row of rows) {
		map.set(row.record_id, {
			fileId: row.file_id,
			fileKey: row.canonical_key,
			parentRecordId: row.parent_record_id === null ? null : row.parent_record_id,
			formHash: formHashOf(row),
			name: row.name,
			lineStart: row.line_start,
			lineEnd: row.line_end,
		});
	}
	return map;
}

/**
 * The record ids of the namespace that sit on the given files (§1.4 step 5: the
 * pair selection of the filter stage takes the records of the changed files,
 * not the files themselves). Ascending, so a caller reads them deterministically.
 */
export function recordIdsOfFilesInNamespace(db: DatabaseSync, namespaceId: number, fileIds: readonly number[]): number[] {
	if (fileIds.length === 0) return [];
	const placeholders = fileIds.map(() => "?").join(", ");
	const rows = queryRows<{ record_id: number }>(
		db.prepare(
			`SELECT record_id FROM records WHERE namespace_id = ? AND file_id IN (${placeholders}) ORDER BY record_id`,
		),
		namespaceId,
		...fileIds,
	);
	return rows.map((row) => row.record_id);
}

// ==== record_blobs (B. Stream 1) ====

/** The compressed projection of the normal form, one-to-one with `records`. */
export interface RecordBlobRow {
	readonly record_id: number;
	readonly form_hash: Uint8Array;
	readonly form_blob: Uint8Array;
}

/** Write a projection (upsert by `record_id`). */
export function upsertRecordBlob(db: DatabaseSync, row: RecordBlobRow): void {
	db
		.prepare(
			`INSERT INTO record_blobs(record_id, form_hash, form_blob)
			 VALUES (?, ?, ?)
			 ON CONFLICT(record_id) DO UPDATE SET form_hash = excluded.form_hash, form_blob = excluded.form_blob`,
		)
		.run(row.record_id, row.form_hash, row.form_blob);
}

/** Read a record's projection — Stream 1 for one record, when the mask named it. */
export function getRecordBlob(db: DatabaseSync, recordId: number): RecordBlobRow | null {
	return (
		queryRow<RecordBlobRow>(prepared(db, "SELECT record_id, form_hash, form_blob FROM record_blobs WHERE record_id = ?"), recordId) ?? null
	);
}

// ==== posting_dict (C. Stream 2) ====

/** A dictionary key and its metadata. */
export interface PostingDictRow {
	readonly feature_id: number;
	readonly namespace_id: number;
	readonly key_hash: Uint8Array;
	readonly df_rank: number;
	readonly df_count: number;
	readonly is_stop: number;
}

/**
 * Register a dictionary key (insert by `(namespace_id, key_hash)` when absent) and
 * return `feature_id`. The metadata (`df_count`, `df_rank`, `is_stop`) is filled by
 * `refreshPostingDictStats` once every posting of the namespace is written; the
 * insert leaves the columns at their initial values.
 */
export function ensurePostingDictKey(db: DatabaseSync, namespaceId: number, keyHash: Uint8Array): number {
	prepared(
		db,
		`INSERT INTO posting_dict(namespace_id, key_hash, df_rank, df_count)
		 VALUES (?, ?, 0, 0)
		 ON CONFLICT(namespace_id, key_hash) DO NOTHING`,
	).run(namespaceId, keyHash);
	const existing = queryRow<{ feature_id: number }>(
		prepared(db, "SELECT feature_id FROM posting_dict WHERE namespace_id = ? AND key_hash = ?"),
		namespaceId,
		keyHash,
	);
	if (existing === undefined) {
		throw new Error("ensurePostingDictKey: the key row was not inserted");
	}

	return existing.feature_id;
}

/**
 * Recompute the dictionary metadata of one namespace from its postings
 * (`is_stop` when `df_count > DF_MAX`; the DF-Rank is isolated per namespace):
 *
 * - `df_count` — the number of records that carry the key (one posting row per
 *   record and key; the multiplicity `postings.count` is not a document count);
 * - `is_stop` — 1 when `df_count > DF_MAX` (DF_MAX comes from `@md-code/utils/csr`);
 * - `df_rank` — the key's rank by `df_count` ascending (rarest key = rank 0,
 *   ties broken by `key_hash` ascending);
 * - dictionary keys left without postings are removed from the namespace.
 */
export function refreshPostingDictStats(db: DatabaseSync, namespaceId: number): void {
	const recordCountRow = queryRow<{ count: number }>(
		prepared(db, "SELECT COUNT(*) AS count FROM records WHERE namespace_id = ?"),
		namespaceId,
	);
	const recordCount = recordCountRow?.count ?? 0;
	prepared(
		db,
		`DELETE FROM posting_dict
		 WHERE namespace_id = ?
		   AND NOT EXISTS (
		     SELECT 1 FROM postings p
		     WHERE p.namespace_id = posting_dict.namespace_id AND p.feature_id = posting_dict.feature_id
		   )`,
	).run(namespaceId);
	const rows = queryRows<{ feature_id: number; df_count: number }>(
		prepared(
			db,
			`SELECT d.feature_id AS feature_id, COUNT(p.record_id) AS df_count
			 FROM posting_dict d
			 LEFT JOIN postings p ON p.namespace_id = d.namespace_id AND p.feature_id = d.feature_id
			 WHERE d.namespace_id = ?
			 GROUP BY d.feature_id
			 ORDER BY df_count ASC, d.key_hash ASC`,
		),
		namespaceId,
	);
	const update = prepared(
		db,
		"UPDATE posting_dict SET df_count = ?, df_rank = ?, is_stop = ? WHERE namespace_id = ? AND feature_id = ?",
	);
	for (let rank = 0; rank < rows.length; rank += 1) {
		const row = rows[rank];
		if (row === undefined) continue;
		update.run(row.df_count, rank, isStopKey(row.df_count, recordCount) ? 1 : 0, namespaceId, row.feature_id);
	}
}

/** All dictionary keys, sorted by `feature_id` — the Stream 2 read order. */
export function allPostingDict(db: DatabaseSync): PostingDictRow[] {
	return queryRows<PostingDictRow>(
		db.prepare("SELECT feature_id, namespace_id, key_hash, df_rank, df_count, is_stop FROM posting_dict ORDER BY feature_id"),
	);
}

/** The dictionary keys of ONE namespace, sorted by `feature_id`. */
export function postingDictOfNamespace(db: DatabaseSync, namespaceId: number): PostingDictRow[] {
	return queryRows<PostingDictRow>(
		db.prepare(
			"SELECT feature_id, namespace_id, key_hash, df_rank, df_count, is_stop FROM posting_dict WHERE namespace_id = ? ORDER BY feature_id",
		),
		namespaceId,
	);
}

// ==== postings (C. Stream 2) ====

/** Which key a record has and how many times. */
export interface PostingsRow {
	readonly namespace_id: number;
	readonly feature_id: number;
	readonly record_id: number;
	readonly count: number;
}

/** Write a posting (upsert by the composite key). */
export function upsertPostings(db: DatabaseSync, row: PostingsRow): void {
	db
		.prepare(
			`INSERT INTO postings(namespace_id, feature_id, record_id, count)
			 VALUES (?, ?, ?, ?)
			 ON CONFLICT(namespace_id, feature_id, record_id) DO UPDATE SET count = excluded.count`,
		)
		.run(row.namespace_id, row.feature_id, row.record_id, row.count);
}

/** All postings, sorted by `(namespace_id, feature_id, record_id)` — the snapshot build order. */
export function allPostings(db: DatabaseSync): PostingsRow[] {
	return queryRows<PostingsRow>(
		db.prepare("SELECT namespace_id, feature_id, record_id, count FROM postings ORDER BY namespace_id, feature_id, record_id"),
	);
}

/** The postings of ONE namespace, sorted by `(feature_id, record_id)`. */
export function postingsOfNamespace(db: DatabaseSync, namespaceId: number): PostingsRow[] {
	return queryRows<PostingsRow>(
		db.prepare(
			"SELECT namespace_id, feature_id, record_id, count FROM postings WHERE namespace_id = ? ORDER BY feature_id, record_id",
		),
		namespaceId,
	);
}

// ==== edges (C. Stream 2) ====

/**
 * An edge of the directed graph (§2.1, table 9; §4.3 "Where it is stored"). One edge for
 * all four products — it carries NO `namespace_id`: the relation is not a product's, so
 * there are no four copies of one edge. `dst_file_id` is NULL when the target lies outside
 * the repository: a `node_modules/<package>/<submodule>` or a `global#<name>`.
 */
export interface EdgeRow {
	readonly src_file_id: number;
	readonly src_record_id: number;
	/** NULL — the target is not a file of the project. */
	readonly dst_file_id: number | null;
	readonly target_symbol: string;
	readonly edge_kind: number;
	/** The refinement of the relation; 0 when the source does not refine it (§4.3). */
	readonly subkind: number;
	readonly flags: number;
}

/** Write an edge (upsert by the composite key; `flags` are overwritten). */
export function upsertEdge(db: DatabaseSync, row: EdgeRow): void {
	db
		.prepare(
			`INSERT INTO edges(src_file_id, src_record_id, dst_file_id, target_symbol, edge_kind, subkind, flags)
			 VALUES (?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT(src_file_id, src_record_id, target_symbol, edge_kind, subkind)
			 DO UPDATE SET dst_file_id = excluded.dst_file_id, flags = excluded.flags`,
		)
		.run(
			row.src_file_id,
			row.src_record_id,
			row.dst_file_id,
			row.target_symbol,
			row.edge_kind,
			row.subkind,
			row.flags,
		);
}

/** All edges, sorted by `(src_file_id, src_record_id)` — the snapshot build order. */
export function allEdges(db: DatabaseSync): EdgeRow[] {
	return queryRows<EdgeRow>(
		db.prepare(
			"SELECT src_file_id, src_record_id, dst_file_id, target_symbol, edge_kind, subkind, flags FROM edges ORDER BY src_file_id, src_record_id",
		),
	);
}

/**
 * The `record_id` of one piece — the record of the SAME piece (same `file_id` and
 * `local_key`) in ANY namespace (§4.3: the edge belongs to the piece, not to a product).
 * The smallest id when the piece has records in several namespaces; `0` when no product
 * emitted a record for it — the edge still counts, the piece is known by its file and its
 * local key.
 */
export function recordIdOfPiece(db: DatabaseSync, fileId: number, localKey: string): number {
	const rows = queryRows<{ record_id: number }>(
		db.prepare("SELECT record_id FROM records WHERE file_id = ? AND local_key = ? ORDER BY record_id"),
		fileId,
		localKey,
	);
	if (rows.length === 0) return 0;

	return rows[0].record_id;
}

// ==== batch write (§2.3, step 4: "the result is written in one transaction";
// §2.6, step 4: "one transaction per batch, then the index.csr.bin snapshot").
// The operations below write the normalization stream of one batch. Each —
// a pure write per the DDL columns and is called by the caller inside `withTransaction`;
// "old rows are deleted before the new ones are written" is done by `deleteRecordsOfFiles`, which
// the caller calls first. The file is domain-blind.

/** BigInt → 8-byte BLOB (big-endian), the convention of all package hashes. */
function bigUint64ToBytes(value: bigint): Uint8Array {
	const bytes = new Uint8Array(8);
	new DataView(bytes.buffer).setBigUint64(0, value, false);

	return bytes;
}

/** The `files` write of one batch file (L0a: mtime/size/content_hash; L0b: export API). */
export interface FileRecordInput {
	readonly canonicalKey: string;
	readonly mtimeMs: number;
	readonly sizeBytes: number;
	readonly contentHash: bigint;
	readonly exportedApiHash: bigint;
	readonly dtsStub: Uint8Array | null;
}

/**
 * The `records` + `record_blobs` + `postings` write of one emitted record (§2.6 step 4).
 * The EDGES are not here: the relations of a piece are shared, they have no namespace, and
 * the session writes them once per file through `upsertEdge` + `recordIdOfPiece` (§4.3
 * "Who builds": the IndexRunner writes them, the taps do not return them).
 */
export interface RecordWriteInput {
	readonly fileId: number;
	readonly localKey: string;
	readonly parentLocalKey: string | null;
	readonly kindCode: number;
	readonly name: string;
	readonly lineStart: number;
	readonly lineEnd: number;
	readonly sizeMetric: number;
	readonly formHash: bigint;
	/** The Stream 1 compressed projection (`encodeBlobZstd(stream1Form)`). */
	readonly formBlob: Uint8Array;
	/** The Stream 2 keys (`EmittedRecord.stream2Postings`). */
	readonly stream2Postings: ReadonlyArray<{ keyHash: bigint; count: number }>;
}

/**
 * Delete the old record rows of files FOR ONE NAMESPACE: `records` of that namespace
 * (cascading `record_blobs` and `postings`) and the shared `edges` whose source is one
 * of the files. The records of the other namespaces stay untouched — each product session
 * rewrites its own projection only (§2.1 namespace isolation). The edges of a
 * re-normalized file are rewritten by the session once, shared by all four products
 * (§4.3).
 */
export function deleteRecordsOfFiles(db: DatabaseSync, namespaceId: number, fileIds: readonly number[]): void {
	const deleteBlob = db.prepare("DELETE FROM record_blobs WHERE record_id = ?");
	const deletePosting = db.prepare("DELETE FROM postings WHERE record_id = ?");
	const deleteMatch = db.prepare("DELETE FROM match_cache WHERE namespace_id = ? AND (record_a = ? OR record_b = ?)");
	const deleteVerdict = db.prepare("DELETE FROM verdicts_cache WHERE namespace_id = ? AND (record_a = ? OR record_b = ?)");
	const deleteRecord = db.prepare("DELETE FROM records WHERE record_id = ?");
	const deleteEdge = db.prepare("DELETE FROM edges WHERE src_file_id = ?");
	for (const fileId of fileIds) {
		for (const row of recordsByFile(db, fileId)) {
			if (row.namespace_id !== namespaceId) continue;
			// The cache tables carry no foreign key to `records`: their rows of the
			// old record ids are dropped by hand before the records are rewritten.
			deleteMatch.run(namespaceId, row.record_id, row.record_id);
			deleteVerdict.run(namespaceId, row.record_id, row.record_id);
			deleteBlob.run(row.record_id);
			deletePosting.run(row.record_id);
			deleteRecord.run(row.record_id);
		}
		deleteEdge.run(fileId);
	}
}

/**
 * Write a file and all its emitted records in one operation (inside
 * `withTransaction`): `files` → delete the old records of the file → `records` +
 * `record_blobs` + `postings` (via `posting_dict`; the dictionary statistics are
 * recomputed by `refreshPostingDictStats` once the namespace's postings are written).
 *
 * The EDGES are NOT written here (§4.3 "Who builds"): the relations of a piece are
 * shared, have no `namespace_id`, and the session writes them once per file — after the
 * records, through `upsertEdge` with the `src_record_id` of `recordIdOfPiece`.
 *
 * Returns the `file_id` and the `record_id`s of the new records in entry order.
 */
export function insertFileRecords(
	db: DatabaseSync,
	namespaceId: number,
	file: FileRecordInput,
	records: readonly RecordWriteInput[],
): { readonly fileId: number; readonly recordIds: readonly number[] } {
	const fileId = upsertFile(db, {
		canonical_key: file.canonicalKey,
		mtime_ms: file.mtimeMs,
		size_bytes: file.sizeBytes,
		content_hash: bigUint64ToBytes(file.contentHash),
		exported_api_hash: bigUint64ToBytes(file.exportedApiHash),
		dts_stub: file.dtsStub,
	});
	deleteRecordsOfFiles(db, namespaceId, [fileId]);

	const recordIds: number[] = [];
	const recordIdByLocalKey = new Map<string, number>();
	for (const input of records) {
		const recordId = insertRecord(db, {
			namespace_id: namespaceId,
			file_id: fileId,
			parent_record_id: null,
			local_key: input.localKey,
			kind_code: input.kindCode,
			name: input.name,
			line_start: input.lineStart,
			line_end: input.lineEnd,
			size_metric: input.sizeMetric,
			form_hash: bigUint64ToBytes(input.formHash),
		});
		recordIds.push(recordId);
		recordIdByLocalKey.set(input.localKey, recordId);

		upsertRecordBlob(db, {
			record_id: recordId,
			form_hash: bigUint64ToBytes(input.formHash),
			form_blob: input.formBlob,
		});

		for (const posting of input.stream2Postings) {
			const featureId = ensurePostingDictKey(db, namespaceId, bigUint64ToBytes(posting.keyHash));
			upsertPostings(db, {
				namespace_id: namespaceId,
				feature_id: featureId,
				record_id: recordId,
				count: posting.count,
			});
		}
	}

	// The edges of this file are written by the session, once, after the records: they have
	// no namespace and their `src_record_id` is the record of the piece in ANY namespace.

	// parent_record_id — in the second pass: the parent's local key may come later.
	const updateParent = db.prepare("UPDATE records SET parent_record_id = ? WHERE record_id = ?");
	for (const input of records) {
		if (input.parentLocalKey === null) continue;
		const parentId = recordIdByLocalKey.get(input.parentLocalKey);
		const recordId = recordIdByLocalKey.get(input.localKey);
		if (parentId === undefined || recordId === undefined) continue;
		updateParent.run(parentId, recordId);
	}

	return { fileId, recordIds };
}

// ==== match_cache (D. Results) ====

/** A ready pair match under the layer L3 hash. */
export interface MatchCacheRow {
	readonly namespace_id: number;
	readonly l3_match_hash: Uint8Array;
	readonly record_a: number;
	readonly record_b: number;
	readonly form_hash_a: Uint8Array;
	readonly form_hash_b: Uint8Array;
	readonly match_blob: Uint8Array;
}

/** Write a match (upsert by the composite key). */
export function upsertMatchCache(db: DatabaseSync, row: MatchCacheRow): void {
	prepared(
		db,
		`INSERT INTO match_cache(namespace_id, l3_match_hash, record_a, record_b, form_hash_a, form_hash_b, match_blob)
		 VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(namespace_id, l3_match_hash, record_a, record_b) DO UPDATE SET
		   form_hash_a = excluded.form_hash_a,
		   form_hash_b = excluded.form_hash_b,
		   match_blob = excluded.match_blob`,
	)
		.run(
			row.namespace_id,
			row.l3_match_hash,
			row.record_a,
			row.record_b,
			row.form_hash_a,
			row.form_hash_b,
			row.match_blob,
		);
}

/**
 * Read a pair's match under BOTH records' current form hashes (§3.2
 * «Свежесть места», rule 2): the row also has to hold the form hashes THIS run
 * computed (`form_hash_a`, `form_hash_b`), because a form can change under the
 * same record ids — a line above the file shifts every element's origin, the
 * form hash changes, and the cached match no longer describes the pairs as
 * they are written. A row kept from the old form must NOT be read.
 */
export function getMatchCache(
	db: DatabaseSync,
	namespaceId: number,
	l3MatchHash: Uint8Array,
	recordA: number,
	recordB: number,
	formHashA: bigint,
	formHashB: bigint,
): MatchCacheRow | null {
	return (
		queryRow<MatchCacheRow>(
			prepared(
				db,
				"SELECT namespace_id, l3_match_hash, record_a, record_b, form_hash_a, form_hash_b, match_blob FROM match_cache WHERE namespace_id = ? AND l3_match_hash = ? AND record_a = ? AND record_b = ? AND form_hash_a = ? AND form_hash_b = ?",
			),
			namespaceId,
			l3MatchHash,
			recordA,
			recordB,
			bigUint64ToBytes(formHashA),
			bigUint64ToBytes(formHashB),
		) ?? null
	);
}

// ==== verdicts_cache (D. Results) ====

/** A ready pair verdict under the layer L4 hash. */
export interface VerdictsCacheRow {
	readonly namespace_id: number;
	readonly l4_policy_hash: Uint8Array;
	readonly record_a: number;
	readonly record_b: number;
	readonly score: number;
	readonly tier: number;
	readonly group_id: number | null;
	readonly meta_blob: Uint8Array;
}

/** Write a verdict (upsert by the composite key). */
export function upsertVerdictsCache(db: DatabaseSync, row: VerdictsCacheRow): void {
	prepared(
		db,
		`INSERT INTO verdicts_cache(namespace_id, l4_policy_hash, record_a, record_b, score, tier, group_id, meta_blob)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(namespace_id, l4_policy_hash, record_a, record_b) DO UPDATE SET
		   score = excluded.score,
		   tier = excluded.tier,
		   group_id = excluded.group_id,
		   meta_blob = excluded.meta_blob`,
	)
		.run(
			row.namespace_id,
			row.l4_policy_hash,
			row.record_a,
			row.record_b,
			row.score,
			row.tier,
			row.group_id,
			row.meta_blob,
		);
}

/** Read a pair's verdict. */
export function getVerdictsCache(
	db: DatabaseSync,
	namespaceId: number,
	l4PolicyHash: Uint8Array,
	recordA: number,
	recordB: number,
): VerdictsCacheRow | null {
	return (
		queryRow<VerdictsCacheRow>(
			prepared(
				db,
				"SELECT namespace_id, l4_policy_hash, record_a, record_b, score, tier, group_id, meta_blob FROM verdicts_cache WHERE namespace_id = ? AND l4_policy_hash = ? AND record_a = ? AND record_b = ?",
			),
			namespaceId,
			l4PolicyHash,
			recordA,
			recordB,
		) ?? null
	);
}
