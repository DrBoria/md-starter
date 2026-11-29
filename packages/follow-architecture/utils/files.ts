"use strict";

// The ONE directory walk: which files of a repo the tool looks at. Scan scope is
// the tool's (extensions, skipped folders, skipped globs), never the
// architecture's — so there is one walker and two callers. The recursion itself
// is the shared one (`@md-code/utils/node/files`): this file only states FA's
// scan scope on top of it.

import * as path from "node:path";
import { minimatch } from "minimatch";
import { walk } from "@md-code/utils/node/files";
import { toRel } from "./imports";
import { notice } from "@md-code/follow-architecture/report/notices";

// The scan scope a caller declares: which extensions to keep, which folders to
// skip, and any file globs to drop.
interface ScanOptions {
	exts: string[];
	ignoreDirs: string[];
	ignoreGlobs?: string[];
}

// Absolute paths of every scanned file under `repoRoot`.
const collectFiles = (repoRoot: string, { exts, ignoreDirs, ignoreGlobs = [] }: ScanOptions): string[] => {
	const extSet = new Set(exts);
	// `dot: true` because the walk below visits dot folders and dot files
	// (`.prettierrc.js`, `apps/.tmp-ssr/…`): an ignore glob that cannot name them is
	// not a scope, and `apps/**` would silently keep the dotted half of the tree.
	const ignored = (rel: string): boolean => ignoreGlobs.some((g) => minimatch(rel, g, { dot: true }));
	// The shared walk tests extensions by suffix, FA by the extension itself:
	// the suffix pre-filter may keep a `x.mts` for `.ts`, the filter below drops
	// it again, so the file list is exactly the one FA always had.
	const files = walk(repoRoot, exts, ignoreDirs, {
		// A dot directory is scan scope like any other here: FA has always
		// visited `.github`, `.changeset` and friends unless listed as ignored.
		dot: true,
		// An unreadable folder is not a scan error: the file list just does not
		// include it (folder facts degrade, the rule still runs). The reason is
		// reported, so a short list never looks like a complete one.
		onUnreadable: (dir, error) => {
			notice(`the folder ${dir} could not be read`, error instanceof Error ? error.message : String(error));
		},
	});
	const out = files.filter(
		(abs) => extSet.has(path.extname(abs)) && !ignored(toRel(repoRoot, abs)),
	);

	// SORTED, always: `readdirSync` returns whatever order the filesystem
	// happens to keep (hashed on btrfs, insertion on ext4), so without this the
	// same tree produced a different report from one machine — or one run — to
	// the next. The order is not cosmetic: a `dedupeBy` finding is reported for
	// the FIRST file that reaches a place, so an unstable list moves the
	// finding between files.
	return out.sort();
};

export { collectFiles };
