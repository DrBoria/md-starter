// Default imports (see json.ts): the ESM namespace of a builtin is frozen, so a
// caller that patches `fs.readdirSync` would not be seen through it.
import fs from "node:fs";
import path from "node:path";
import type { Dirent } from "node:fs";

// NODE-ONLY. Nothing in this file reads `process.cwd()`, a workspace root or a
// build-tool path: every entry point takes the directory it works on. The module
// is therefore safe to consume from a published package installed anywhere — an
// ESLint plugin process included — and has no import-time side effect. Runtime
// dependencies are `node:*` modules only.

// Defaults for the directory walk — the md-code policy, not a contract: pass all
// three explicitly for a different repository. Extension matching is a suffix
// match (`endsWith`), not `path.extname`, in every program that shares this walk.
const DEFAULT_EXTS: readonly string[] = [".ts", ".tsx", ".js", ".jsx"];
const DEFAULT_IGNORE_DIRS: readonly string[] = ["node_modules", "dist", "build", "out", "coverage"];
// The repo marker the walk-up looks for when a caller does not pass its own list.
const DEFAULT_ROOT_MARKERS: readonly string[] = [".git"];

interface WalkOptions {
	// Visit dot-entries too. A dot directory usually holds tooling, not source,
	// so the default skips them; a caller whose scan scope lists such folders
	// by name opts back in.
	dot?: boolean;
	// Called for a folder the walk could not read, instead of dropping it in
	// silence: a short file list must never look like a complete one.
	onUnreadable?: (dir: string, error: unknown) => void;
}

// Absolute paths of every file under `dir` whose name ends with one of `exts`,
// in depth-first `readdirSync` order. Dot-entries and `ignoreDirs` folders are
// skipped unless `dot` asks for them; a folder that cannot be read contributes
// nothing (no throw) and is reported through `onUnreadable` when given.
const walk = (
	dir: string,
	exts: readonly string[] = DEFAULT_EXTS,
	ignoreDirs: readonly string[] = DEFAULT_IGNORE_DIRS,
	{ dot = false, onUnreadable }: WalkOptions = {},
): string[] => {
	const ignoreSet = new Set(ignoreDirs);
	const out: string[] = [];
	const visit = (d: string): void => {
		let list: Dirent[];
		try {
			list = fs.readdirSync(d, { withFileTypes: true });
		} catch (error) {
			onUnreadable?.(d, error);

			return;
		}
		for (const entry of list) {
			if ((!dot && entry.name.startsWith(".")) || ignoreSet.has(entry.name)) continue;
			const full = path.join(d, entry.name);
			if (entry.isDirectory()) {
				visit(full);
			} else if (exts.some((e) => entry.name.endsWith(e))) {
				out.push(full);
			}
		}
	};
	visit(dir);

	return out;
};

interface FindRepoRootOptions {
	// Some callers only accept a directory as the repo root when it ALSO holds a
	// package.json (a bare `.git` next to the tool's own dir is not enough).
	// Default false: the marker alone decides, which is the older behaviour.
	requirePackageJson?: boolean;
}

// True when `dir` carries one of the markers (and, if asked, a package.json).
// `requirePackageJson` is checked FIRST so a directory without a package.json is
// skipped without ever being read — the same short-circuit the callers had.
const hasMarker = (dir: string, markerSet: Set<string>, requirePackageJson: boolean): boolean => {
	if (requirePackageJson && !fs.existsSync(path.join(dir, "package.json"))) return false;
	if (!fs.existsSync(dir)) return false;
	try {
		return fs.readdirSync(dir).some((name) => markerSet.has(name));
	} catch {
		// An unreadable directory carries no visible marker: the walk-up reports
		// "not this one" and keeps going, exactly as it does for a missing dir.
		return false;
	}
};

// Walk up from `startDir` to the first directory carrying one of `markers`;
// `null` when the filesystem root is reached without a hit. Pure: the start
// directory is an argument, never the cwd, and nothing is cached or written.
const findRepoRoot = (
	startDir: string,
	markers: readonly string[] = DEFAULT_ROOT_MARKERS,
	{ requirePackageJson = false }: FindRepoRootOptions = {},
): string | null => {
	const markerSet = new Set(markers);
	let dir = path.resolve(startDir);
	for (;;) {
		if (hasMarker(dir, markerSet, requirePackageJson)) return dir;
		const parent = path.dirname(dir);
		if (parent === dir) return null;
		dir = parent;
	}
};

export { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_ROOT_MARKERS, walk, findRepoRoot };
export type { FindRepoRootOptions, WalkOptions };
