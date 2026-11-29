"use strict";

// What a package folder says about its own entry points. An alias target is a
// folder or an entry file; a SUBPATH of that package is described by the package's
// manifest (`exports`, `typesVersions`), which names BUILD artifacts — while the
// architecture talks about the sources those artifacts were built from. So the
// artifact's path tail is matched against the scanned files of that package.
//
// This is the ONE reader of a package manifest: the import resolver and the
// config's alias patterns both ask it, so neither grows its own copy.

import * as fs from "node:fs";
import * as path from "node:path";
import { isList, isObj, type FieldValue } from "@md-code/follow-architecture/utils/field";

// A target that ends in a source extension names a FILE; anything else a folder.
const ENTRY_FILE = /\.[cm]?[jt]sx?$/;

const norm = (p: string | null | undefined): string =>
	String(p ?? "")
		.replace(/\\/g, "/")
		.replace(/^\.\//, "")
		.replace(/\/+$/, "");

const isFile = (p: string): boolean => ENTRY_FILE.test(norm(p));

// The folder an alias target names: the target itself, or the entry file's own.
const folderOf = (target: string): string => (isFile(target) ? norm(target).replace(/\/[^/]*$/, "") : norm(target));

// ── the manifest ────────────────────────────────────────────────────────────
type Manifest = { exports?: FieldValue; typesVersions?: FieldValue };

// Read once per folder per process: a run asks the same package hundreds of times
// (one question per import) and the file cannot change under a run.
const manifests = new Map<string, Manifest | null>();

const manifestOf = (repoRoot: string | null | undefined, folder: string): Manifest | null => {
	if (repoRoot == null) return null;
	const key = `${repoRoot}\u0000${folder}`;
	const cached = manifests.get(key);
	if (cached !== undefined) return cached;
	let manifest: Manifest | null = null;
	try {
		manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, folder, "package.json"), "utf8"));
	} catch {
		// A package without a manifest publishes no subpaths; the folder reading
		// still answers, so this is not worth a notice.
		manifest = null;
	}
	manifests.set(key, manifest);

	return manifest;
};

// The path a condition object names. `types` first: the source mirror is what the
// architecture talks about, the built file is an artifact of it.
const CONDITIONS = ["types", "import", "default", "node", "require"];

const pathIn = (value: FieldValue): string | null => {
	if (typeof value === "string") return value;
	if (isList(value)) {
		for (const item of value) {
			const found = pathIn(item);
			if (found) return found;
		}

		return null;
	}
	if (!isObj(value)) return null;
	for (const condition of CONDITIONS) {
		const found = pathIn(value[condition]);
		if (found) return found;
	}

	return null;
};

// `exports["./subpath"]` — the public entry a subpath names, if the package has
// one. An import may spell the built file's extension (`@pkg/chip.js`); the
// manifest never does, so the extension-less spelling is asked too.
const exportsPath = (manifest: Manifest | null, rest: string): string | null => {
	const entries = manifest?.exports;
	if (!isObj(entries)) return null;
	const bare = norm(rest).replace(ENTRY_FILE, "");
	for (const name of bare === rest ? [rest] : [rest, bare]) {
		for (const key of [`./${name}`, `./${name}.js`, `./${name}/index`, `./${name}.ts`]) {
			const found = key in entries ? pathIn(entries[key]) : null;
			if (found) return found;
		}
	}

	return null;
};

// One `typesVersions` pattern: an exact name, or a `*` that captures the middle.
const fromPattern = (pattern: string, target: FieldValue, rest: string): string | null => {
	const name = norm(pattern);
	const star = name.indexOf("*");
	if (star === -1) return name === rest ? pathIn(target) : null;
	const head = name.slice(0, star);
	const tail = name.slice(star + 1);
	if (!rest.startsWith(head) || !rest.endsWith(tail)) return null;
	const found = pathIn(target);
	const captured = rest.slice(head.length, rest.length - tail.length);

	return found ? norm(found).replace("*", captured) : null;
};

// `typesVersions[version][pattern]` — the second place a package may describe a
// subpath, read with the SAME tail rule once a pattern names a path.
const typesVersionPath = (manifest: Manifest | null, rest: string): string | null => {
	const versions = manifest?.typesVersions;
	if (!isObj(versions)) return null;
	for (const table of Object.values(versions)) {
		if (!isObj(table)) continue;
		for (const [pattern, target] of Object.entries(table)) {
			const found = fromPattern(pattern, target, rest);
			if (found) return found;
		}
	}

	return null;
};

// ── artifact → source ───────────────────────────────────────────────────────
const SOURCE_EXTS = [".tsx", ".ts", ".d.ts"];

const scannedSets = new WeakMap<readonly string[], Set<string>>();
const scannedOf = (repoFiles: readonly string[]): Set<string> => {
	let scanned = scannedSets.get(repoFiles);
	if (!scanned) {
		scanned = new Set(repoFiles.map(norm));
		scannedSets.set(repoFiles, scanned);
	}

	return scanned;
};

// The scanned file an artifact was built from: the artifact's own segments, tried
// from the LONGEST suffix down, against the files of that package. The build
// folder (`dist/types/…`) is in no source path, so the first suffix a source file
// ends with is the answer.
const sourceOf = (folder: string, artifact: string, repoFiles: readonly string[]): string | null => {
	const segments = norm(artifact)
		.replace(/\.d\.ts$/, "")
		.replace(ENTRY_FILE, "")
		.split("/")
		.filter(Boolean);
	const scanned = scannedOf(repoFiles);
	for (let i = 0; i < segments.length; i += 1) {
		const tail = segments.slice(i).join("/");
		for (const ext of SOURCE_EXTS) {
			const file = `${folder}/${tail}${ext}`;
			if (scanned.has(file)) return file;
		}
	}

	return null;
};

// Every public subpath a package publishes, as sources — what `@pkg/*` means for
// a package that has no folders to walk.
const publicSources = (folder: string, manifest: Manifest | null, repoFiles: readonly string[]): string[] => {
	const entries = manifest?.exports;
	if (!isObj(entries)) return [];
	const out: string[] = [];
	for (const [key, value] of Object.entries(entries)) {
		if (!key.startsWith("./")) continue;
		const artifact = pathIn(value);
		const source = artifact ? sourceOf(folder, artifact, repoFiles) : null;
		if (source) out.push(source);
	}

	return out;
};

export {
	ENTRY_FILE,
	norm,
	isFile,
	folderOf,
	manifestOf,
	exportsPath,
	typesVersionPath,
	sourceOf,
	publicSources,
	type Manifest,
};
