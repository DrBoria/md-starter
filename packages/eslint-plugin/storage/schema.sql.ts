"use strict";

// storage/schema.sql.ts — the DDL schema of `index.sqlite` (§2.1 "The single
// domain-blind SQLite DB and the binary companion index.csr.bin"). Eleven tables — the
// full list of the architecture's storage structures; transcribed verbatim from
// the document, no changes on top of the schema.
// The file is domain-blind: not a single product name, not a single node
// kind — only tables, columns and DDL indexes.

export const SCHEMA_SQL = `
	-- packages/eslint-plugin/storage/schema.sql.ts (domain-blind DDL schema)
	CREATE TABLE IF NOT EXISTS run_meta (
	  key   TEXT PRIMARY KEY,
	  value TEXT NOT NULL
	) WITHOUT ROWID;

	CREATE TABLE IF NOT EXISTS namespaces (
	  namespace_id INTEGER PRIMARY KEY AUTOINCREMENT,
	  name         TEXT NOT NULL UNIQUE
	);

	CREATE TABLE IF NOT EXISTS layer_versions (
	  namespace_id   INTEGER PRIMARY KEY REFERENCES namespaces(namespace_id),
	  l2_index_hash  BLOB NOT NULL,
	  l3_match_hash  BLOB NOT NULL,
	  l4_policy_hash BLOB NOT NULL,
	  df_epoch       INTEGER NOT NULL DEFAULT 1
	);

	CREATE TABLE IF NOT EXISTS files (
	  file_id           INTEGER PRIMARY KEY AUTOINCREMENT,
	  canonical_key     TEXT NOT NULL UNIQUE,
	  mtime_ms          INTEGER NOT NULL,
	  size_bytes        INTEGER NOT NULL,
	  content_hash      BLOB NOT NULL,
	  exported_api_hash BLOB NOT NULL,
	  dts_stub          BLOB
	);

	CREATE TABLE IF NOT EXISTS records (
	  record_id        INTEGER PRIMARY KEY AUTOINCREMENT,
	  namespace_id     INTEGER NOT NULL REFERENCES namespaces(namespace_id),
	  file_id          INTEGER NOT NULL REFERENCES files(file_id) ON DELETE CASCADE,
	  parent_record_id INTEGER,
	  local_key        TEXT NOT NULL,
	  kind_code        INTEGER NOT NULL,
	  name             TEXT NOT NULL,
	  line_start       INTEGER NOT NULL,
	  line_end         INTEGER NOT NULL,
	  size_metric      INTEGER NOT NULL,
	  form_hash        BLOB NOT NULL,
	  UNIQUE(namespace_id, file_id, local_key)
	);
	CREATE INDEX IF NOT EXISTS idx_records_ns_file ON records(namespace_id, file_id);
	CREATE INDEX IF NOT EXISTS idx_records_ns_hash ON records(namespace_id, form_hash);

	-- STREAM 1: exact canonical values (msgpackr + zstd level 1)
	CREATE TABLE IF NOT EXISTS record_blobs (
	  record_id INTEGER PRIMARY KEY REFERENCES records(record_id) ON DELETE CASCADE,
	  form_hash BLOB NOT NULL,
	  form_blob BLOB NOT NULL
	);

	-- STREAM 2: the key dictionary (Epoch-Pinned DF-Rank isolated per namespace_id)
	CREATE TABLE IF NOT EXISTS posting_dict (
	  feature_id   INTEGER PRIMARY KEY AUTOINCREMENT,
	  namespace_id INTEGER NOT NULL REFERENCES namespaces(namespace_id),
	  key_hash     BLOB NOT NULL,
	  df_rank      INTEGER NOT NULL,
	  df_count     INTEGER NOT NULL,
	  is_stop      INTEGER NOT NULL DEFAULT 0,
	  UNIQUE(namespace_id, key_hash)
	);

	CREATE TABLE IF NOT EXISTS postings (
	  namespace_id INTEGER NOT NULL,
	  feature_id   INTEGER NOT NULL,
	  record_id    INTEGER NOT NULL,
	  count        INTEGER NOT NULL DEFAULT 1,
	  PRIMARY KEY (namespace_id, feature_id, record_id)
	) WITHOUT ROWID;
	CREATE INDEX IF NOT EXISTS idx_postings_record ON postings(record_id);

	-- The relations of pieces: one edge for all four products, no namespace (§4.3).
	-- Target: a file of the project, node_modules/<package>/<submodule>, or global#<name> (§1.3).
	-- dst_file_id is NULL for the two targets that lie outside the repository; the key of
	-- the row is the relation itself (source, target, kind, subkind), never a product.
	CREATE TABLE IF NOT EXISTS edges (
	  src_file_id   INTEGER NOT NULL,
	  src_record_id INTEGER NOT NULL,
	  dst_file_id   INTEGER,
	  target_symbol TEXT NOT NULL,
	  edge_kind     INTEGER NOT NULL,
	  subkind       INTEGER NOT NULL DEFAULT 0,
	  flags         INTEGER NOT NULL DEFAULT 0,
	  PRIMARY KEY (src_file_id, src_record_id, target_symbol, edge_kind, subkind)
	) WITHOUT ROWID;
	CREATE INDEX IF NOT EXISTS idx_edges_dst ON edges(dst_file_id, target_symbol);

	CREATE TABLE IF NOT EXISTS match_cache (
	  namespace_id  INTEGER NOT NULL,
	  l3_match_hash BLOB NOT NULL,
	  record_a      INTEGER NOT NULL,
	  record_b      INTEGER NOT NULL,
	  form_hash_a   BLOB NOT NULL,
	  form_hash_b   BLOB NOT NULL,
	  match_blob      BLOB NOT NULL,
	  PRIMARY KEY (namespace_id, l3_match_hash, record_a, record_b)
	) WITHOUT ROWID;

	CREATE TABLE IF NOT EXISTS verdicts_cache (
	  namespace_id   INTEGER NOT NULL,
	  l4_policy_hash BLOB NOT NULL,
	  record_a      INTEGER NOT NULL,
	  record_b      INTEGER NOT NULL,
	  score          REAL NOT NULL,
	  tier           INTEGER NOT NULL,
	  group_id       INTEGER,
	  meta_blob      BLOB NOT NULL,
	  PRIMARY KEY (namespace_id, l4_policy_hash, record_a, record_b)
	) WITHOUT ROWID;
`;
