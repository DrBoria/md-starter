"use strict";

// storage/csr-snapshot.ts — the owner of `index.csr.bin` (§2.1 "The single
// domain-blind SQLite DB and the binary companion index.csr.bin"). The snapshot is two
// TypedArray views (PostingCsrView and EdgeCsrView, a snapshot of tables 7–9) in one file
// with a 64-byte header and `csr_generation_hash`. Read once as one
// buffer, the TypedArrays lay over it without copying; written atomically
// (`.tmp` → rename); when the hash disagrees with the DB's `run_meta` the snapshot is
// considered stale and rebuilt by the caller. The file is domain-blind: not a single
// product name.

import { closeSync, existsSync, mkdirSync, openSync, readSync, renameSync, statSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { createHash } from "node:crypto";

import type { EdgeCsrView, PostingCsrView } from "@md-code/utils/csr";
import { deserializeEdgeCsrView, deserializePostingCsrView, serializeEdgeCsrView, serializePostingCsrView } from "@md-code/utils/csr";

import type { DatabaseSync } from "node:sqlite";
import type { EdgeRow, PostingsRow, PostingDictRow } from "./sqlite-store";
import { allEdges, allPostings, allPostingDict, getRunMeta, setRunMeta } from "./sqlite-store";

/**
 * The layout of `index.csr.bin`:
 *
 *   [0..32)    `csr_generation_hash` — a hex string (ASCII), the fingerprint of the bodies;
 *   [32..36)   length of the PostingCsrView body (uint32, little-endian);
 *   [36..40)   length of the EdgeCsrView body (uint32, little-endian);
 *   [40..64)   reserved (zeros);
 *   [64..64+pl)   PostingCsrView body — bytes of `serializePostingCsrView`;
 *   [64+pl..)    EdgeCsrView body — bytes of `serializeEdgeCsrView`.
 *
 * The bodies lie next to each other in one buffer: the file is read as one piece, and the
 * TypedArray views lay over their own piece without copying (§2.1, step 5).
 */
const HEADER_SIZE = 64;
const GENERATION_HASH_BYTES = 32;
const OFFSET_POSTING_LENGTH = 32;
const OFFSET_EDGE_LENGTH = 36;

/** The `run_meta` key under which the snapshot generation hash lives (§2.1). */
export const CSR_GENERATION_HASH_KEY = "csr_generation_hash";

/**
 * Read `index.csr.bin` as one buffer and parse it into two views.
 *
 * Returns the pair of views or `null` if the snapshot is missing or stale
 * (`csr_generation_hash` in the header does not match the DB's `run_meta`, or the body
 * lengths do not add up with the file size) — then the caller rebuilds the snapshot
 * (§2.1: "is automatically and atomically rebuilt from SQLite").
 *
 * @param csrBinPath - the path of `index.csr.bin`
 * @param db - the opened DB: checks the generation hash against `run_meta`
 */
export function readCsrSnapshot(csrBinPath: string, db: DatabaseSync): { readonly postings: PostingCsrView; readonly edges: EdgeCsrView } | null {
	if (!existsSync(csrBinPath)) return null;

	const size = statSync(csrBinPath).size;
	if (size < HEADER_SIZE) return null;

	// One dedicated buffer for the whole file: the views below lay over it without copies.
	const buffer = Buffer.allocUnsafe(size);
	const fd = openSync(csrBinPath, "r");
	try {
		let offset = 0;
		while (offset < size) {
			const read = readSync(fd, buffer, offset, size - offset, offset);
			if (read === 0) break;
			offset += read;
		}
	} finally {
		closeSync(fd);
	}
	const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);

	const headerView = new DataView(bytes.buffer, bytes.byteOffset, HEADER_SIZE);
	const generationHash = buffer.subarray(0, GENERATION_HASH_BYTES).toString("ascii");
	if (getRunMeta(db, CSR_GENERATION_HASH_KEY) !== generationHash) return null;

	const postingLength = headerView.getUint32(OFFSET_POSTING_LENGTH, true);
	const edgeLength = headerView.getUint32(OFFSET_EDGE_LENGTH, true);
	if (HEADER_SIZE + postingLength + edgeLength !== size) return null;

	const postings = deserializePostingCsrView(bytes.subarray(HEADER_SIZE, HEADER_SIZE + postingLength));
	const edges = deserializeEdgeCsrView(bytes.subarray(HEADER_SIZE + postingLength, HEADER_SIZE + postingLength + edgeLength));
	return { postings, edges };
}

/**
 * Atomically write `index.csr.bin` and record `csr_generation_hash` in `run_meta`.
 *
 * The bodies are written to a temporary `.tmp` file, then `rename`-ed over the target —
 * there is never a partial snapshot on disk.
 *
 * @param csrBinPath - the path of `index.csr.bin`
 * @param postings - the PostingCsrView view
 * @param edges - the EdgeCsrView view
 * @param db - the DB: writes the generation hash into `run_meta`
 */
export function writeCsrSnapshot(csrBinPath: string, postings: PostingCsrView, edges: EdgeCsrView, db: DatabaseSync): void {
	const postingBytes = serializePostingCsrView(postings);
	const edgeBytes = serializeEdgeCsrView(edges);
	const generationHash = hashSnapshotGeneration(postingBytes, edgeBytes);

	const header = new Uint8Array(HEADER_SIZE);
	header.set(Buffer.from(generationHash, "ascii"), 0);
	const headerView = new DataView(header.buffer, header.byteOffset, HEADER_SIZE);
	headerView.setUint32(OFFSET_POSTING_LENGTH, postingBytes.length, true);
	headerView.setUint32(OFFSET_EDGE_LENGTH, edgeBytes.length, true);

	mkdirSync(dirname(csrBinPath), { recursive: true });
	const fd = openSync(`${csrBinPath}.tmp`, "w");
	try {
		writeSync(fd, header, 0, HEADER_SIZE, 0);
		writeSync(fd, postingBytes, 0, postingBytes.length, HEADER_SIZE);
		writeSync(fd, edgeBytes, 0, edgeBytes.length, HEADER_SIZE + postingBytes.length);
	} finally {
		closeSync(fd);
	}

	renameSync(`${csrBinPath}.tmp`, csrBinPath);
	setRunMeta(db, CSR_GENERATION_HASH_KEY, generationHash);
}

/**
 * Build the snapshot from SQLite and write it atomically (§2.3, step 4: "one
 * transaction per batch, then the index.csr.bin snapshot").
 *
 * Reads tables 7–9 (`posting_dict`, `postings`, `edges`), builds two
 * views from them and writes `index.csr.bin` with a new `csr_generation_hash`.
 *
 * @param csrBinPath - the path of `index.csr.bin`
 * @param db - the opened DB
 */
export function buildCsrSnapshot(csrBinPath: string, db: DatabaseSync): void {
	const postings = buildPostingCsrViewFromRows(allPostingDict(db), allPostings(db));
	const edges = buildEdgeCsrViewFromRows(allEdges(db));
	writeCsrSnapshot(csrBinPath, postings, edges, db);
}

/**
 * The snapshot fingerprint: SHA-256 over the two serialized bodies, 16 bytes in hex (32
 * characters).
 *
 * The same fingerprint is written into the file header (field `[0..32)`) and into the
 * DB's `run_meta`; a mismatch when reading means the snapshot is stale.
 */
function hashSnapshotGeneration(postingBytes: Uint8Array, edgeBytes: Uint8Array): string {
	return createHash("sha256").update(postingBytes).update(edgeBytes).digest("hex").slice(0, 32);
}

/** 8-byte BLOB → bigint in big-endian order (the document's `blake2b64` convention). */
function toBigUint64(bytes: Uint8Array): bigint {
	if (bytes.length !== 8) {
		throw new Error(`posting_dict.key_hash: expected an 8-byte BLOB, got ${String(bytes.length)}`);
	}
	return new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, false);
}

/** Compare two unsigned 64-bit numbers for the dictionary sort. */
function compareUint64(left: bigint, right: bigint): number {
	return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Build the `PostingCsrView` from the rows of tables 7–8 (`posting_dict`, `postings`).
 *
 * §2.1: `keyHashes` are sorted by `key_hash` for O(log F) binary search;
 * `offsets[i]..offsets[i+1]` — the slice of key `i`'s postings; `dfRanks`/`stopFlags` —
 * dictionary metadata; `recordIds`/`counts` — from `postings`.
 */
/**
 * Restrict a snapshot's PostingCsrView to the postings of one namespace: keep only
 * the postings whose record belongs to the namespace (a record id predicate — the
 * storage stays domain-blind), rebuild the offsets and keep the feature metadata
 * (a feature left with no postings is harmless).
 */
export function restrictPostingCsrViewToRecords(
	view: PostingCsrView,
	belongsToNamespace: (recordId: number) => boolean,
): PostingCsrView {
	const recordIds: number[] = [];
	const counts: number[] = [];
	const offsets = new Uint32Array(view.featureCount + 1);
	for (let feature = 0; feature < view.featureCount; feature += 1) {
		offsets[feature] = recordIds.length;
		const start = view.offsets[feature] ?? 0;
		const end = view.offsets[feature + 1] ?? start;
		for (let index = start; index < end; index += 1) {
			const recordId = view.recordIds[index];
			if (recordId === undefined || !belongsToNamespace(recordId)) continue;
			recordIds.push(recordId);
			counts.push(view.counts[index] ?? 0);
		}
	}
	offsets[view.featureCount] = recordIds.length;

	return {
		featureCount: view.featureCount,
		postingCount: recordIds.length,
		keyHashes: view.keyHashes,
		offsets,
		recordIds: Uint32Array.from(recordIds),
		counts: Uint16Array.from(counts),
		dfRanks: view.dfRanks,
		stopFlags: view.stopFlags,
	};
}

export function buildPostingCsrViewFromRows(dictRows: readonly PostingDictRow[], postingRows: readonly PostingsRow[]): PostingCsrView {
	const sortedDict = [...dictRows].sort((left, right) => compareUint64(toBigUint64(left.key_hash), toBigUint64(right.key_hash)));
	const featureCount = sortedDict.length;

	const keyHashes = new BigUint64Array(featureCount);
	const offsets = new Uint32Array(featureCount + 1);
	const dfRanks = new Uint32Array(featureCount);
	const stopFlags = new Uint8Array(featureCount);
	const indexByFeatureId = new Map<number, number>();
	for (let i = 0; i < featureCount; i++) {
		const row = sortedDict[i];
		keyHashes[i] = toBigUint64(row.key_hash);
		dfRanks[i] = row.df_rank;
		stopFlags[i] = row.is_stop;
		indexByFeatureId.set(row.feature_id, i);
	}

	const postingCount = postingRows.length;
	const recordIds = new Uint32Array(postingCount);
	const counts = new Uint16Array(postingCount);

	const countsPerFeature = new Uint32Array(featureCount);
	for (let i = 0; i < postingCount; i++) {
		const index = indexByFeatureId.get(postingRows[i].feature_id);
		if (index !== undefined) countsPerFeature[index]++;
	}

	let running = 0;
	for (let i = 0; i < featureCount; i++) {
		offsets[i] = running;
		running += countsPerFeature[i];
	}
	offsets[featureCount] = running;

	const cursor = new Uint32Array(featureCount);
	for (let i = 0; i < postingCount; i++) {
		const row = postingRows[i];
		const index = indexByFeatureId.get(row.feature_id);
		if (index === undefined) continue;
		const position = offsets[index] + cursor[index];
		recordIds[position] = row.record_id;
		counts[position] = row.count;
		cursor[index]++;
	}

	return { featureCount, postingCount, keyHashes, offsets, recordIds, counts, dfRanks, stopFlags };
}

/**
 * Build the `EdgeCsrView` from the rows of table 9 (`edges`).
 *
 * §§2.1–2.2: the nodes are the unique file identifiers (`src_file_id`,
 * `dst_file_id`) sorted in ascending order; `edgeMeta` packs ONE word per edge with
 * NO namespace bits — the edge is shared by all four products, so it carries no
 * namespace here (§4.3): bits[0..7]=subkind, bits[8..15]=edgeKind, bits[16..31]=flags;
 * `labelIds` — indices into the interned `target_symbol` table; `rev*` — the reverse walk
 * ("who imports") with a reference back into `edgeMeta`.
 *
 * An edge whose target is NOT a file of the project (`dst_file_id` is NULL — a
 * `node_modules/<package>/<submodule>` or a `global#<name>`, §1.3) stays in the forward
 * walk, because its target is known by `labelIds`; it joins no node of the reverse walk,
 * because there is no file to walk back from.
 */
export function buildEdgeCsrViewFromRows(edgeRows: readonly EdgeRow[]): EdgeCsrView {
	// A node IS the FILE id (§2.1: "nodes are the unique file ids of src_file_id /
	// dst_file_id"; the EdgeCsrView table holds `edges.dst_file_id` in `dstNodeIds`, and
	// `edge-walk.ts` walks by file id — a filter holds record ids and answers the file of
	// each through `recordMeta`). `nodeCount` is one past the greatest file id, so every
	// file id is a valid node index; a file without edges holds an empty slice. Node 0 is
	// never a file id (ids start at 1) and stays the sentinel for a target outside the
	// repository (`dst_file_id` NULL).
	let nodeCount = 1;
	for (const edge of edgeRows) {
		if (edge.src_file_id + 1 > nodeCount) nodeCount = edge.src_file_id + 1;
		if (edge.dst_file_id !== null && edge.dst_file_id + 1 > nodeCount) nodeCount = edge.dst_file_id + 1;
	}
	const edgeCount = edgeRows.length;

	const labels: string[] = [];
	const labelIndexBySymbol = new Map<string, number>();
	for (const edge of edgeRows) {
		if (!labelIndexBySymbol.has(edge.target_symbol)) {
			labelIndexBySymbol.set(edge.target_symbol, labels.length);
			labels.push(edge.target_symbol);
		}
	}

	const fwdOffsets = new Uint32Array(nodeCount + 1);
	const revOffsets = new Uint32Array(nodeCount + 1);
	for (const edge of edgeRows) {
		fwdOffsets[edge.src_file_id + 1]++;
		// A target outside the repository names no node, so no reverse slot is counted on it.
		if (edge.dst_file_id !== null) revOffsets[edge.dst_file_id + 1]++;
	}
	for (let i = 1; i <= nodeCount; i++) {
		fwdOffsets[i] += fwdOffsets[i - 1];
		revOffsets[i] += revOffsets[i - 1];
	}

	const dstNodeIds = new Uint32Array(edgeCount);
	const edgeMeta = new Uint32Array(edgeCount);
	const labelIds = new Uint32Array(edgeCount);
	const revSrcIds = new Uint32Array(edgeCount);
	const revEdgeIdx = new Uint32Array(edgeCount);

	const fwdCursor = fwdOffsets.slice(0, nodeCount);
	const revCursor = revOffsets.slice(0, nodeCount);
	for (let i = 0; i < edgeCount; i++) {
		const edge = edgeRows[i];
		const forward = fwdCursor[edge.src_file_id]++;
		// An unresolved target points at node 0, never at a fabricated file id.
		dstNodeIds[forward] = edge.dst_file_id === null ? 0 : edge.dst_file_id;
		// NO namespace bits: the edge is one for all four products (§4.3).
		edgeMeta[forward] = (edge.subkind & 0xff) | ((edge.edge_kind & 0xff) << 8) | ((edge.flags & 0xffff) << 16);
		labelIds[forward] = labelIndexBySymbol.get(edge.target_symbol)!;

		// The reverse slot of an outside-repository edge stays empty — there is no file to walk back from.
		if (edge.dst_file_id === null) continue;
		const reverse = revCursor[edge.dst_file_id]++;
		revSrcIds[reverse] = edge.src_file_id;
		revEdgeIdx[reverse] = i;
	}

	return { nodeCount, edgeCount, fwdOffsets, dstNodeIds, edgeMeta, labelIds, revOffsets, revSrcIds, revEdgeIdx, labelTable: labels };
}
