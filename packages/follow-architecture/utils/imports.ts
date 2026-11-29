"use strict";

// Import resolution — the one mechanism by which any entity points at another
// file. A reference is either an alias (see the `aliases` entity) or a relative
// module path.
//
// The lookup itself is TypeScript's (`resolveModuleName` with the aliases
// injected as `paths`), so the engine never keeps its own list of extensions or
// index files — the compiler that parses the code decides where an import
// points. The files it may find are the ones the tool actually scans
// (`repoFiles`) plus whatever the project has loaded, so a resolution never
// escapes the architecture's own file set.

import * as path from "node:path";
import { ts, type Project, type SourceFile } from "ts-morph";
import { notice } from "@md-code/follow-architecture/report/notices";
import { resolveReference } from "./resolve";
import { locateAlias, splitAlias } from "./aliases";
import { folderOf } from "./packages";

// The `aliases` map of the architecture: alias → folder or entry file.
type Aliases = Record<string, string>;

const norm = (p: string): string => String(p).replace(/\\/g, "/");
const toRel = (repoRoot: string, filePath: string): string => norm(path.relative(repoRoot, filePath));

// The YAML `aliases` map says `alias → folder or entry file`, which is exactly
// what TypeScript's `paths` expresses in two entries: the alias itself and its
// subpaths (`alias/x` → `folder/x`).
//
// An alias that names a FILE (`"@md-code/styles": packages/styles/index.ts`) is the
// common case, and its subpaths go through that file's DIRECTORY: `index.ts/*`
// names a folder that cannot exist, so `@md-code/styles/themes/viking` never resolved
// and the checker failed on it later. Where a target sits is the alias module's
// answer (`folderOf`), not a second reading of it here.
const pathsOf = (aliases?: Aliases): Record<string, string[]> => {
	const paths: Record<string, string[]> = {};
	for (const [alias, target] of Object.entries(aliases ?? {})) {
		paths[alias] = [target];
		paths[`${alias}/*`] = [`${folderOf(target)}/*`];
	}

	return paths;
};

// The folders the scanned files live in, derived once per file list: the
// resolver asks "does this folder exist" far more often than it asks anything
// else, and a folder exists here when the architecture has a file in it.
const foldersCache = new WeakMap<readonly string[], Set<string>>();
const foldersOf = (repoFiles: readonly string[]): Set<string> => {
	let folders = foldersCache.get(repoFiles);
	if (!folders) {
		folders = new Set([""]);
		for (const file of repoFiles ?? []) {
			const parts = file.split("/");
			for (let i = 1; i < parts.length; i += 1) folders.add(parts.slice(0, i).join("/"));
		}
		foldersCache.set(repoFiles, folders);
	}

	return folders;
};

// Where the resolver may look: the scanned file list, plus the project's own
// file system (a real project reads the disk, a test project reads memory).
const resolutionHost = (project: Project, repoRoot: string, repoFiles: readonly string[]): ts.ModuleResolutionHost => {
	const files = project.getFileSystem();
	const scanned = new Set(repoFiles ?? []);
	const folders = foldersOf(repoFiles ?? []);

	return {
		fileExists: (p: string): boolean => scanned.has(toRel(repoRoot, p)) || files.fileExistsSync(p),
		readFile: (p: string): string | undefined => {
			try {
				return files.readFileSync(p);
			} catch (error) {
				const e: { code?: string; message?: string } = error;
				// The resolver PROBES paths, so a missing file is an answer, not a
				// failure. Any other reason is reported: that file exists and is
				// unreadable, which changes what the analysis knows.
				if (e.code !== "ENOENT") notice(`the file ${p} could not be read`, e.message ?? String(e));

				return undefined;
			}
		},
		directoryExists: (p: string): boolean => folders.has(toRel(repoRoot, p)) || files.directoryExistsSync(p),
		// `node_modules` walks are not a relation the architecture can describe:
		// anything resolved outside the scanned set is dropped below anyway.
		getDirectories: (): string[] => [],
		realpath: (p: string): string => p,
		useCaseSensitiveFileNames: (): boolean => true,
	};
};

// Everything the resolver needs about one run: the repo root, the alias map and
// the scanned file list.
interface ResolveContext {
	repoRoot: string;
	aliases?: Aliases;
	repoFiles?: readonly string[];
}

// The resolver's own setup, built ONCE per project and file list: the scanned-file
// set, the compiler options and the host are identical for every import in a run.
// Rebuilding them per import made resolution quadratic in the file count — a fresh
// `Set` of every scanned path for each of tens of thousands of imports.
interface ResolveSetup {
	repoRoot: string;
	repoFiles: readonly string[];
	aliases?: Aliases;
	scanned: Set<string>;
	options: ts.CompilerOptions;
	host: ts.ModuleResolutionHost;
}
const setups = new WeakMap<Project, ResolveSetup>();
// The setup is keyed by the ARRAY the caller passes: the same reference means the
// same scanned set (the caller must not mutate an array it handed in). A default
// `[]` would be a fresh reference per call and would miss the cache every time,
// so the empty case has one constant.
const NO_FILES: readonly string[] = [];
const setupOf = (
	project: Project,
	repoRoot: string,
	aliases?: Aliases,
	repoFiles: readonly string[] = NO_FILES,
): ResolveSetup => {
	const cached = setups.get(project);
	if (cached && cached.repoFiles === repoFiles && cached.repoRoot === repoRoot && cached.aliases === aliases)
		return cached;

	const setup: ResolveSetup = {
		repoRoot,
		repoFiles,
		aliases,
		scanned: new Set(repoFiles),
		options: {
			baseUrl: repoRoot,
			paths: pathsOf(aliases),
			moduleResolution: ts.ModuleResolutionKind.Node10,
			allowJs: true,
		},
		host: resolutionHost(project, repoRoot, repoFiles),
	};
	setups.set(project, setup);

	return setup;
};

// Resolve an import source (relative path or alias) to a repo-relative file.
// A resolution that lands outside the scanned set (a `.d.ts`, a file in an
// ignored folder) is not a relation the architecture can talk about → null.
//
// The compiler answers for folders, entry files and plain module paths. A package
// that publishes SUBPATHS has neither a root file nor a folder per subpath —
// `"./chip"` is `dist/types/atoms/Chip/index.d.ts`, built from
// `atoms/Chip/index.tsx` — so those subpaths are asked of the package's own
// `exports`, through the ONE alias reader (`utils/aliases`), never a second one.
const aliasedSource = (specifier: string, setup: ResolveSetup): string | null => {
	const alias = splitAlias(setup.aliases, specifier);
	if (!alias || !setup.repoFiles.length) return null;
	const place = locateAlias(setup.aliases, alias.name, alias.rest, {
		repoRoot: setup.repoRoot,
		repoFiles: setup.repoFiles,
	});
	for (const file of place?.files ?? []) if (setup.scanned.has(file)) return file;

	return null;
};

const resolveImport = (
	sf: SourceFile,
	source: string,
	{ repoRoot, aliases, repoFiles }: ResolveContext,
): string | null => {
	const setup = setupOf(sf.getProject(), repoRoot, aliases, repoFiles);

	return resolveReference(
		source || null,
		(specifier) => {
			const hit = ts.resolveModuleName(specifier, sf.getFilePath(), setup.options, setup.host).resolvedModule;
			const rel = hit ? toRel(repoRoot, hit.resolvedFileName) : null;
			// The compiler's answer IS the relation — unless it lands outside the
			// scanned set (a built mirror of a published subpath) or nowhere at all.
			if (rel != null && (!repoFiles || setup.scanned.has(rel))) return rel;
			// Without a scanned set there is nothing to check an answer against: the
			// compiler's own answer stands, as it always did.
			if (!repoFiles) return rel;

			return aliasedSource(specifier, setup);
		},
		(rel) => rel,
	);
};

export { resolveImport, toRel, pathsOf };
export type { ResolveContext };
