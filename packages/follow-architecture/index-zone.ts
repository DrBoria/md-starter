"use strict";

// WHICH FILES A WARM RUN HAS TO READ AGAIN. The summary in the light section
// answers for the bytes of its own file, but not all of a file's facts are decided
// there: a type, a usage
// count or an import is answered by ANOTHER file, and a file that moved changes
// the answers of its neighbours. So freshness cannot be "the file's own hash
// matches" — the zone adds everything the change can reach: the imports (what
// this file reads), the importers (what reads this file) and, transitively, their
// neighbours, plus the folders those files sit in (a folder-level finding is a
// statement about the folder's members).
//
// A zone that has grown past `MAX_ZONE` files is no longer a neighbourhood: the
// change touched something everything depends on, and reading the whole scan
// again is both simpler and no slower.
//
// A file that DISAPPEARED is the one change the index cannot report: the index
// answers only for paths a run names, and the walk no longer names it. It is
// still visible through the survivors that imported it — those are stale anyway —
// and its own record is still in the index, which is what names the files IT
// pointed at: their answers ("who uses me") were decided by a file that no longer
// exists.

import * as fs from "node:fs";
import * as path from "node:path";
import { lightAt, type Index, type Light } from "./fa-index";

// Files read again in one run.
const MAX_ZONE = 200;
// A directory's own members are part of the zone, but a folder with more files
// than this is treated as "everything".
const MAX_FOLDER = 400;

// Importers of every file, from the summaries' dependency lists.
const importersOf = (light: Map<string, Light>, relOf: ReadonlyMap<string, string>): Map<string, string[]> => {
	const out = new Map<string, string[]>();
	for (const [abs, entry] of light) {
		const rel = relOf.get(abs);
		if (rel === undefined) continue;
		for (const dep of entry.summary.deps) {
			const list = out.get(dep) ?? [];
			list.push(rel);
			out.set(dep, list);
		}
	}

	return out;
};

const expand = (out: Set<string>, queue: string[], rels: readonly string[]): void => {
	for (const rel of rels) {
		if (out.has(rel)) continue;
		out.add(rel);
		queue.push(rel);
	}
};

// The transitive closure of `seeds` over the given edge sets, stopping once the
// answer is already too large to be worth narrowing.
const closureOf = (
	seeds: readonly string[],
	edges: readonly ((rel: string) => readonly string[])[],
	limit: number,
): Set<string> => {
	const out = new Set<string>(seeds);
	const queue = [...seeds];
	for (let at = 0; at < queue.length && out.size <= limit; at += 1) {
		for (const next of edges) expand(out, queue, next(queue[at]));
	}

	return out;
};

// A folder's own members, or null when the folder is too large to treat as a zone.
const folderMates = (repoFiles: readonly string[], rels: readonly string[]): string[] | null => {
	const dirs = new Set(rels.map((rel) => path.posix.dirname(rel)));
	const out: string[] = [];
	for (const rel of repoFiles) if (dirs.has(path.posix.dirname(rel))) out.push(rel);

	return out.length > MAX_FOLDER ? null : out;
};

// A dependency that is not part of the scan is not a lost dependency: an import of
// `react` resolves into `node_modules`, and a file the scope excluded (another
// extension, an ignored folder) is still on disk. Only a path that the scan would
// have covered AND that is no longer there means the file went away.
const EXISTS = new Map<string, boolean>();

const isGone = (root: string, rel: string, known: ReadonlySet<string>): boolean => {
	if (known.has(rel)) return false;
	const cached = EXISTS.get(rel);
	if (cached !== undefined) return cached;
	const exists = fs.existsSync(path.resolve(root, rel));
	EXISTS.set(rel, exists);

	return !exists;
};

// The files that changed since the last run: no summary, a summary this tool
// cannot use, or one that names a dependency that is gone.
const staleOf = (args: {
	light: Map<string, Light>;
	absFiles: readonly string[];
	repoFiles: readonly string[];
	root: string;
}): string[] => {
	const { light, absFiles, repoFiles, root } = args;
	const known = new Set(repoFiles);
	const out: string[] = [];
	for (let at = 0; at < absFiles.length; at += 1) {
		const entry = light.get(absFiles[at]);
		const fresh = entry !== undefined && !entry.summary.deps.some((dep) => isGone(root, dep, known));
		if (!fresh) out.push(repoFiles[at]);
	}

	return out;
};

// The files a gone file pointed at. `null` means the targets cannot be known (the
// index never held the gone file), and the caller then reads everything.
const lostTargets = (args: {
	index: Index;
	light: Map<string, Light>;
	repoFiles: readonly string[];
	root: string;
}): string[] | null => {
	const { index, light, repoFiles, root } = args;
	const known = new Set(repoFiles);
	const gone = new Set<string>();
	for (const entry of light.values()) {
		for (const dep of entry.summary.deps) if (isGone(root, dep, known)) gone.add(dep);
	}
	if (gone.size === 0) return [];
	const targets: string[] = [];
	for (const rel of gone) {
		const entry = lightAt(index, path.resolve(root, rel));
		if (entry === null) return null;
		targets.push(...entry.summary.deps);
	}

	return targets;
};

// A file the index has never seen brings facts nobody has read yet — and its
// imports are facts about OTHER files: an export it starts to use gains a
// reference, and a reference travels through barrels. So the added file's own
// dependencies join the zone, and so do theirs while new ones keep appearing.
// The reverse direction (a file that goes away) needs none of this: `zoneOf`
// already read the tombstone's deps.
const depsOfAdded = (
	added: readonly string[],
	depsOf: (abs: string) => readonly string[],
	absOf: ReadonlyMap<string, string>,
	zone: ReadonlySet<string>,
): Set<string> => {
	const extra = new Set<string>();
	for (const rel of added) {
		for (const dep of depsOf(absOf.get(rel) ?? "")) if (!zone.has(dep) && absOf.has(dep)) extra.add(dep);
	}

	return extra;
};

const extendZone = (
	args: {
		zone: Set<string>;
		known: ReadonlySet<string>;
		depsOf: (abs: string) => readonly string[];
		absOf: ReadonlyMap<string, string>;
		repoFiles: readonly string[];
	},
	extract: (paths: ReadonlySet<string>) => number,
): number => {
	const { zone, known, depsOf, absOf, repoFiles } = args;
	let added = [...zone].filter((rel) => !known.has(absOf.get(rel) ?? ""));
	let extracted = 0;
	for (;;) {
		const extra = depsOfAdded(added, depsOf, absOf, zone);
		if (extra.size === 0) return extracted;
		if (zone.size + extra.size > MAX_ZONE) {
			// The addition pulls in more than a neighbourhood: read everything.
			for (const rel of repoFiles) zone.add(rel);

			return extracted + extract(zone);
		}
		for (const rel of extra) zone.add(rel);
		extracted += extract(extra);
		added = [...extra];
	}
};

type ZoneArgs = {
	index: Index;
	light: Map<string, Light>;
	absFiles: readonly string[];
	repoFiles: readonly string[];
	root: string;
};

// What must be read again, and how many files changed.
const zoneOf = (args: ZoneArgs): { zone: Set<string>; stale: number } => {
	const { index, light, absFiles, repoFiles, root } = args;
	const stale = staleOf({ light, absFiles, repoFiles, root });
	const absOf = new Map<string, string>();
	const relOf = new Map<string, string>();
	for (let at = 0; at < repoFiles.length; at += 1) {
		absOf.set(repoFiles[at], absFiles[at]);
		relOf.set(absFiles[at], repoFiles[at]);
	}
	const importers = importersOf(light, relOf);
	const depsOfRel = (rel: string): readonly string[] => light.get(absOf.get(rel) ?? "")?.summary.deps ?? [];
	const importersOfRel = (rel: string): readonly string[] => importers.get(rel) ?? [];
	const lost = lostTargets({ index, light, repoFiles, root });
	const seeds = lost === null ? [...repoFiles] : [...stale, ...lost];
	const widened = closureOf(seeds, [depsOfRel, importersOfRel], MAX_ZONE);
	const mates = folderMates(repoFiles, [...widened]);
	const zone = mates === null ? new Set(repoFiles) : new Set([...widened, ...mates]);

	return { zone, stale: stale.length };
};

export { zoneOf, importersOf, closureOf, extendZone, MAX_ZONE, MAX_FOLDER };
export type { ZoneArgs };
