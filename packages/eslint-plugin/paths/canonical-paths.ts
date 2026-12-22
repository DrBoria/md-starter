"use strict";

// packages/eslint-plugin/paths/canonical-paths.ts — cross-platform
// canonicalization of paths and aliases before any FS reads and any SQLite access
// (§1.3). The canonical key of a file satisfies four invariants (§1.3):
//   1. relative to the real physical root of the repository
//      (fs.realpathSync.native(rootDir));
//   2. written in POSIX format with forward slashes `/`, no leading `./`;
//   3. resolves symlinks and Windows junctions;
//   4. preserves the true case of the file name on disk.
// Extension resolution — the same function as alias resolution (§1.3 "Extensions do not
// work separately": utils/fs/imports.ts, utils/fs/aliases.ts — one
// resolver, one configuration source). No lists of kinds/extensions/
// ignores in code (§1.3 "Ban"): only the config knows what to try.
//
// Calls are fitted to the actual @md-code/utils/fs signatures (see the report):
//   - toPosixPath/stripTrailingSlash/matchAliasPrefix are absent in utils/fs —
//     the POSIX form comes from absolutePosix/canonicalRoot, path comparison —
//     from samePath; the trailing slash and prefix matching are described here, without a list.
//   - resolveModule in the document = resolveImports from utils/fs/imports for one
//     specifier; compilerOptionsOf comes from the same module.

import fs from "node:fs";
import path from "node:path";

import {
	absolutePosix,
	canonicalRoot,
	matchAliasPrefix,
	relativePathOf,
	samePath,
	stripTrailingSlash,
} from "@md-code/utils/fs";
import type { ImportStatement } from "@md-code/utils/fs/imports";
import { compilerOptionsOf, resolveImports } from "@md-code/utils/fs/imports";

export interface AliasEntry {
	readonly prefix: string; // "@md-code/styles" or "@/*"
	readonly target: string; // canonical POSIX key: "packages/styles/index.ts"
	readonly isWildcard: boolean;
}

export interface PathCanonicalizer {
	readonly rootRealPosix: string;
	readonly aliases: readonly AliasEntry[];
	toCanonicalKey(inputPath: string): string;
	resolveSpecifier(specifier: string, fromCanonicalFile?: string): string | null;
	toOsPath(canonicalKey: string): string;
}

// stripTrailingSlash is imported from @md-code/utils/fs (see above).

// A file that exists may be written via a symlink; a file that does not exist yet
// (an editor buffer, a deleted file) must give the same string it will
// give when it appears. realpathSync.native resolves symlinks and junctions; if
// the file is not found, the nearest existing parent is resolved, and the missing
// segments are glued back on.
const normalizeRealPath = (absPath: string): string => {
	try {
		return absolutePosix(fs.realpathSync.native(absPath));
	} catch {
		const dir = path.dirname(absPath);
		const base = path.basename(absPath);
		try {
			return `${absolutePosix(fs.realpathSync.native(dir))}/${base}`;
		} catch {
			return absolutePosix(path.resolve(absPath));
		}
	}
};

// compareByPrefix: the longer prefix first, ties by string.
// This is a sort of resolution ordering, not a list: which prefixes exist —
// the config decides.
const compareByPrefix = (left: AliasEntry, right: AliasEntry): number =>
	right.prefix.length - left.prefix.length || left.prefix.localeCompare(right.prefix);

export const createPathCanonicalizer = (
	rootDir: string,
	rawAliasMaps: readonly Record<string, string | readonly string[]>[] = [],
	tsconfigs: readonly string[] = [],
): PathCanonicalizer => {
	const resolvedRoot = path.resolve(rootDir);
	// The real physical root in canonical POSIX form: realpath of the root
	// is already canonical, the trailing slash is removed once.
	const rootRealPosix = stripTrailingSlash(normalizeRealPath(resolvedRoot));
	const rootPrefix = `${rootRealPosix}/`;
	const caseInsensitive = process.platform === "win32";

	// Comparison "path === root": case-insensitive on Windows (canonicalRoot
	// normalizes both sides), strict on Linux/ext4 (samePath).
	const isRoot = (realPath: string): boolean =>
		caseInsensitive ? samePath(canonicalRoot(realPath), canonicalRoot(resolvedRoot)) : samePath(realPath, rootRealPosix);
	// Comparison "path is inside root": the same segment boundary as in canonicalPath.
	const isInside = (realPath: string): boolean =>
		caseInsensitive ? realPath.toLowerCase().startsWith(rootPrefix.toLowerCase()) : realPath.startsWith(rootPrefix);

	const toCanonicalKey = (inputPath: string): string => {
		const cleaned = inputPath.replace(/\\/g, "/");
		const abs = path.isAbsolute(cleaned) ? cleaned : path.resolve(resolvedRoot, cleaned);
		const real = normalizeRealPath(abs);
		// Comparison with the root — by the canonical form (case-insensitive on
		// Windows), cutting — by the string of the real path: true case.
		if (isInside(real)) return real.slice(rootPrefix.length);
		if (isRoot(real)) return ".";
		// File outside the root: the key is relative, `..` is preserved (§1.3, invariant 1:
		// "relative to the real physical root"). relativePathOf gives
		// the POSIX form with `..` segments preserved.
		return relativePathOf(resolvedRoot, real);
	};

	const aliases: AliasEntry[] = [];
	for (const map of rawAliasMaps) {
		for (const [rawKey, rawVal] of Object.entries(map)) {
			const targetRaw = Array.isArray(rawVal) ? rawVal[0] : rawVal;
			if (!targetRaw) continue;
			// The alias prefix — without the trailing `/*` (`/*` is cut, not `*`).
			// Then aliasHeadOf compares at the segment boundary (`prefix + "/"`),
			// and aliasTargetOf cuts the tail by `prefix.length + 1` — a single form.
			const isWildcard = rawKey.endsWith("/*");
			const prefix = isWildcard ? rawKey.slice(0, -2) : rawKey;
			const targetNorm = targetRaw.endsWith("/*") ? targetRaw.slice(0, -2) : targetRaw;
			const targetKey = stripTrailingSlash(toCanonicalKey(targetNorm));
			aliases.push({ prefix, target: targetKey, isWildcard });
		}
	}
	aliases.sort(compareByPrefix);

	// Which extensions and which index file to try — NOT a constant. Only the config
	// knows them: compilerOptions from tsconfig and the nodes tree from
	// architecture.yaml. Resolution runs by the same function as the alias — there is no
	// second mechanism (§1.3 "Extensions do not work separately").
	//
	// The anchor of compilerOptionsOf is BOTH ends: `fileName` sets from which file
	// TypeScript searches for the nearest tsconfig (otherwise the answer depends on the
	// caller's cwd),
	// and the root itself — `root`, from which the aliases are resolved.
	const anchorFile = path.join(resolvedRoot, "index.ts");
	const resolveOptions = compilerOptionsOf({
		tsconfig: tsconfigs.length === 0 ? null : tsconfigs,
		aliases: [],
		root: resolvedRoot,
		fileName: anchorFile,
	});
	// probe = resolveImports for one specifier: the TypeScript-resolver itself
	// knows the project's `paths` (via options) and the extensions (via options).
	// The anchor is the OS path of the ROOT: a canonical key is relative to the
	// root, so it is probed as a RELATIVE specifier (`./<key>`) from the root —
	// the one spelling TypeScript resolves against the containing file. A bare
	// key (`src/api`) is read as a package name and never as a file, and an
	// anchor equal to the key itself resolves nothing (a file is not its own
	// containing folder).
	const probeCanonical = (keyToProbe: string): string | null => {
		const relative =
			keyToProbe.startsWith("./") || keyToProbe.startsWith("../")
				? keyToProbe
				: `./${keyToProbe.replace(/^\/+/, "")}`;
		const statement: ImportStatement = { specifier: relative, kind: "import", names: [] };
		const resolved = resolveImports([statement], { fileName: anchorFile, options: resolveOptions })[0];
		const file = resolved?.file;

		return file === null || file === undefined ? null : toCanonicalKey(file);
	};

	const resolveSpecifier = (specifier: string, fromCanonicalFile?: string): string | null => {
		const cleanSpec = specifier.replace(/\\/g, "/");
		if (cleanSpec.startsWith("./") || cleanSpec.startsWith("../")) {
			if (!fromCanonicalFile) return null;
			// A join of the source file's directory with the written specifier. For a
			// root-level file `dirname` is `.`, so `path.posix.join` alone collapses
			// `./Badge` to `Badge` — a plain name that resolves as BARE and never as
			// a file. The `./` prefix is restored so the anchor keeps its meaning:
			// relative to the key's own directory, never the root alone.
			const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromCanonicalFile), cleanSpec));
			// `path.posix.normalize` drops the leading `./`, and for a root-level
			// source (`dirname` = `.`) a same-directory import collapses to a plain
			// name (`Badge`), which the resolver reads as BARE and never finds. Only
			// a joined path with NO directory at all needs the prefix restored; one
			// that already carries a segment (`./src/x`, `../y`) is left as-is.
			const keyToProbe = path.posix.dirname(joined) === "." ? `./${joined}` : joined;

			return probeCanonical(keyToProbe);
		}
		// Matching the alias prefix and its canonical target — in @md-code/utils/fs
		// (matchAliasPrefix). The longest segment boundary wins.
		const matched = matchAliasPrefix(cleanSpec, aliases);
		if (matched === null) return null;

		return probeCanonical(matched);
	};

	const toOsPath = (canonicalKey: string): string => path.join(resolvedRoot, ...canonicalKey.split("/"));

	return Object.freeze({ rootRealPosix, aliases: Object.freeze(aliases), toCanonicalKey, resolveSpecifier, toOsPath });
};
