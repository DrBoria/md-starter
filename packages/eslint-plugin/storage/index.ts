"use strict";

// storage/index.ts — single entry of the `storage` layer (§1.2: «storage/{schema.sql,
// sqlite-store,csr-snapshot}.ts — owner of the SQLite WAL DDL schema and the
// binary index.csr.bin snapshot»). Exports everything: the DDL schema, DB open,
// operations over the eleven tables, read/write/collection of `index.csr.bin`.

export { SCHEMA_SQL } from "./schema.sql";

export type {
	EdgeRow,
	FileRecordInput,
	FileRow,
	LayerVersionRow,
	MatchCacheRow,
	PostingsRow,
	PostingDictRow,
	RecordBlobRow,
	RecordRow,
	RecordWriteInput,
	SqliteStoreOptions,
	VerdictsCacheRow,
} from "./sqlite-store";

export {
	allEdges,
	allNamespaces,
	allPostings,
	allPostingDict,
	allRunMeta,
	createNamespace,
	deleteRecordsOfFiles,
	ensurePostingDictKey,
	getFile,
	getFileByKey,
	getLayerVersions,
	getMatchCache,
	getNamespace,
	getRecord,
	getRecordBlob,
	getRunMeta,
	getVerdictsCache,
	insertFileRecords,
	insertRecord,
	openSqliteStore,
	postingDictOfNamespace,
	postingsOfNamespace,
	recordIdOfPiece,
	recordIdsOfFilesInNamespace,
	recordMetaOfNamespace,
	recordsByFile,
	refreshPostingDictStats,
	setRunMeta,
	upsertEdge,
	upsertFile,
	upsertLayerVersions,
	upsertMatchCache,
	upsertPostings,
	upsertRecordBlob,
	upsertVerdictsCache,
	withTransaction,
} from "./sqlite-store";

export {
	buildCsrSnapshot,
	buildEdgeCsrViewFromRows,
	buildPostingCsrViewFromRows,
	CSR_GENERATION_HASH_KEY,
	readCsrSnapshot,
	restrictPostingCsrViewToRecords,
	writeCsrSnapshot,
} from "./csr-snapshot";
