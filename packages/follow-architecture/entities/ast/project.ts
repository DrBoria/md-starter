"use strict";

// LOADING a source file into the run's project. One Project per run, one
// reader per file; single-file components keep their line grid. Nothing here
// knows entities, folders or rules — it only answers "give me the parsed file".

import { Project, ts, type ResolutionHost, type SourceFile } from "ts-morph";
import { pathsOf } from "@md-code/follow-architecture/utils/imports.js";

// The architecture's alias map.
type AliasMap = Record<string, string>;

// Where a dependency begins.
const DEPENDENCY_DIR = "/node_modules/";

// Two kinds of declaration under it are NOT dependencies: the compiler's own
// library, which types the primitives every file uses, and the `@types`
// packages — ambient declarations (`console`, `process`, the JSX runtime) that
// no import resolves, yet every file's facts are written in.
const COMPILER_LIB = "/typescript/lib/lib.";
const TYPES_DIR = "/node_modules/@types/";

const isCompilerLib = (file: string): boolean => file.includes(COMPILER_LIB) && file.endsWith(".d.ts");

// A module that resolved INTO a package: its `.d.ts` is a fact about a
// dependency, not a relation the architecture can describe. It is refused at
// the program's OWN resolution, so those files never enter the program at all —
// a value imported from a package then has no type (`any`), while a type
// declared in a neighbouring repo file stays the type it is.
const isDependency = (file: string): boolean =>
	file.includes(DEPENDENCY_DIR) && !file.includes(TYPES_DIR) && !isCompilerLib(file);

// The program's module resolution, with dependencies refused. `ts.resolveModuleName`
// does the real work through the host ts-morph hands over, so repo files, aliases
// and the compiler library resolve exactly as before; only the verdict on a
// dependency changes.
const resolutionHost = (host: ts.ModuleResolutionHost, getOptions: () => ts.CompilerOptions): ResolutionHost => ({
	resolveModuleNames: (names: string[], containingFile: string) => {
		const options = getOptions();

		return names.map((name) => {
			const resolved = ts.resolveModuleName(name, containingFile, options, host).resolvedModule;
			if (!resolved) return undefined;

			return isDependency(resolved.resolvedFileName) ? undefined : resolved;
		});
	},
});

// One Project per run. Files are added explicitly (never from tsconfig), so the
// engine is independent of the repo's build config; aliases come only from the
// YAML. `skipAddingFilesFromTsConfig` keeps the project empty until we add a file.
const createTsProject = ({ repoRoot, aliases }: { repoRoot?: string; aliases?: AliasMap } = {}): Project =>
	new Project({
		compilerOptions: {
			allowJs: true,
			jsx: ts.JsxEmit.Preserve,
			esModuleInterop: true,
			// The SAME aliases the facts resolve imports with, handed to the compiler
			// that resolves them (`pathsOf`, in `utils/imports` — one translation). No
			// tsconfig is read: the YAML is the only description of where a name
			// points, so a project fact and an import fact cannot disagree.
			...(repoRoot ? { baseUrl: repoRoot, paths: pathsOf(aliases) } : {}),
		},
		skipAddingFilesFromTsConfig: true,
		useInMemoryFileSystem: false,
		resolutionHost,
	});

// One line of a single-file component, kept or blanked by the script walk.
type ScriptState = { inside: boolean; opened: boolean };

// The opening `<script …>` line: everything after the tag is script text; a
// same-line `</script>` closes the block again.
const openedLine = (line: string, state: ScriptState): string => {
	const after = line.slice(line.indexOf(">") + 1);
	if (/<\/script>/.test(after)) {
		state.inside = false;

		return after.replace(/<\/script>[\s\S]*$/, "");
	}
	state.inside = true;
	state.opened = true;

	return after;
};

// A line INSIDE the script block: kept until `</script>` cuts it.
const insideLine = (line: string, state: ScriptState): string => {
	if (/<\/script>/.test(line)) {
		state.inside = false;

		return line.slice(0, line.indexOf("</script>"));
	}

	return line;
};

// A single-file component (.vue / .svelte) holds its TypeScript inside
// `<script>`. Only that block is parsed; every other line is blanked so the
// line numbers a finding reports still match the file the editor shows.
const extractScript = (text: string): { text: string; opened: boolean } => {
	const lines = String(text).split("\n");
	const state: ScriptState = { inside: false, opened: false };
	const kept = lines.map((line) => {
		if (!state.inside && /<script\b[^>]*>/.test(line)) return openedLine(line, state);
		if (state.inside) return insideLine(line, state);

		return "";
	});

	return { text: kept.join("\n"), opened: state.opened };
};

const SFC_RE = /\.(vue|svelte)$/i;

const sourceTextFor = (abs: string, text: string): string => (SFC_RE.test(abs) ? extractScript(text).text : text);

// A file already loaded with the SAME text is reused: the pipeline re-reads the
// linted file on every check, and replacing the source would forget every node
// other facts (a scope's object literals) still hold — a value resolver walking
// a cached literal of that very file would then crash on a removed node.
const loadSourceFile = (project: Project, abs: string, text: string): SourceFile => {
	const source = sourceTextFor(abs, text);
	const existing = project.getSourceFile(abs);
	if (existing && existing.getFullText() === source) return existing;

	return project.createSourceFile(abs, source, { overwrite: true });
};

export { createTsProject, loadSourceFile };
export type { AliasMap };
