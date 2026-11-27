// The node-only entry of `@md-code/utils` (`@md-code/utils/node`). Named exports
// only, no import-time side effects, `node:*` runtime dependencies only — none
// of this is reachable from the browser entries (`.`, `./evidence`, …)
// and nothing here assumes a monorepo layout or a cwd.
export { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_ROOT_MARKERS, walk, findRepoRoot } from "./files.js";
export type { FindRepoRootOptions, WalkOptions } from "./files.js";
export { writeJson } from "./json.js";
export { openIndex } from "./file-index.js";
export type { FileIndex, FileRecord, FileStatus, JsonValue, OpenOptions, ScanResult } from "./file-index.js";
