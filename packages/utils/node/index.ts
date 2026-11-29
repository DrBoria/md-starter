// The node-only entry of `@md-code/utils` (`@md-code/utils/node`). Named exports
// only, no import-time side effects, `node:*` runtime dependencies only — none
// of this is reachable from the browser entries (`.`, `./evidence`, …)
// and nothing here assumes a monorepo layout or a cwd.
export { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_ROOT_MARKERS, walk, findRepoRoot } from "./files";
export type { FindRepoRootOptions, WalkOptions } from "./files";
export { writeJson } from "./json";
export { openIndex } from "./file-index";
export type { FileIndex, FileRecord, FileStatus, JsonValue, OpenOptions, ScanResult } from "./file-index";
