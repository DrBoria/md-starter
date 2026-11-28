#!/usr/bin/env node
// Subpath closure check for `@md-code/utils`.
//
// The rule this package follows: a folder is one kind of work, its subpath is
// the only way in, and importing a folder must not pull a NEIGHBOUR folder (or a
// bare package, or React) along. This script walks the source graph of every
// declared subpath and fails when a subpath reaches outside its own folder.
//
//   node scripts/check-subpaths.mjs          # source graph
//   node scripts/check-subpaths.mjs --built  # also imports each built subpath
//
// Exit code 1 means the rule is broken somewhere in the table.

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const SOURCE_IMPORT = /\bfrom\s*["']([^"']+)["']/g;

/** The subpaths the package publishes: `@md-code/utils` + one per folder. */
const subpaths = Object.keys(pkg.exports).filter((subpath) => subpath !== ".");

/** The source file behind one subpath, taken from its declared type entry. */
const sourceOf = (subpath) => {
	const types = pkg.exports[subpath].types;

	return resolve(root, types.replace(/^\.\/dist\/types\//, "").replace(/\.d\.ts$/, ".ts"));
};

/** The TypeScript file behind a relative specifier, with or without `.js`. */
const resolveSource = (from, specifier) => {
	const base = resolve(from, specifier.replace(/\.js$/, ""));
	const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];

	return candidates.find((candidate) => existsSync(candidate)) ?? null;
};

/** Every relative module `file` reaches, transitively, as absolute paths. */
const reach = (file) => {
	const seen = new Set();
	const queue = [file];
	while (queue.length > 0) {
		const current = queue.pop();
		if (seen.has(current)) continue;
		seen.add(current);
		const text = readFileSync(current, "utf8");
		for (const match of text.matchAll(SOURCE_IMPORT)) {
			const specifier = match[1];
			if (!specifier.startsWith(".")) continue;
			const target = resolveSource(dirname(current), specifier);
			if (target === null) {
				throw new Error(`${current}: cannot resolve "${specifier}" (${resolve(dirname(current), specifier)})`);
			}
			queue.push(target);
		}
	}

	return [...seen];
};

/** The bare specifiers `file` reaches (must be none, or `node:` from ./node only). */
const bareSpecifiers = (file, files) => {
	const found = new Set();
	for (const module of files) {
		const text = readFileSync(module, "utf8");
		for (const match of text.matchAll(SOURCE_IMPORT)) {
			if (!match[1].startsWith(".")) found.add(match[1]);
		}
	}

	return [...found];
};

let failures = 0;
const rows = [];
for (const subpath of subpaths) {
	const source = sourceOf(subpath);
	// A subpath may reach its OWN domain folder (`./node/logger` is still the
	// node domain) but never a sibling domain.
	const folder = resolve(root, source.slice(root.length + 1).split(sep)[0]);
	const files = reach(source);
	const escaped = files.filter((file) => !file.startsWith(folder + sep) && file !== folder);
	const bare = bareSpecifiers(source, files);
	// `node:*` is allowed inside the node domain only. The test follows the
	// domain folder, not the subpath name, because a top-level alias (`./logger`)
	// may point at a file that lives in it.
	const domain = source.slice(root.length + 1).split(sep)[0];
	const allowedBare = domain === "node" ? bare.every((name) => name.startsWith("node:")) : bare.length === 0;
	const ok = escaped.length === 0 && allowedBare;
	if (!ok) failures += 1;
	rows.push({
		subpath,
		entry: source.slice(root.length + 1),
		modules: files.length,
		escaped: escaped.map((file) => file.slice(root.length + 1)),
		bare,
		ok,
	});
}

// Every FOLDER named by a subpath must have its index.ts behind it. The
// aliases (`./debounce`, `./withPagination`, `./logger`) point at a file, not a
// folder.
const isFolder = (subpath) => {
	const target = resolve(root, subpath.slice(2));

	return existsSync(target) && statSync(target).isDirectory();
};
const missing = Object.keys(pkg.exports)
	.filter((subpath) => subpath !== "." && isFolder(subpath))
	.filter((subpath) => !existsSync(resolve(root, subpath.slice(2), "index.ts")))
	.map((subpath) => subpath.slice(2));

const width = Math.max(...rows.map((row) => row.subpath.length));
for (const row of rows) {
	const note = row.escaped.length > 0 ? ` ESCAPES: ${row.escaped.join(", ")}` : "";
	const bare = row.bare.length > 0 ? ` IMPORTS: ${row.bare.join(", ")}` : "";
	console.log(
		`${row.ok ? "ok  " : "FAIL"}  ${row.subpath.padEnd(width)}  ${String(row.modules).padStart(3)} module(s)${note}${bare}`,
	);
}
for (const folder of missing) {
	failures += 1;
	console.log(`FAIL  ./${folder.padEnd(width - 2)}  no index.ts behind the subpath`);
}
console.log(`\n${rows.length} subpath(s), ${failures} failure(s)`);

if (process.argv.includes("--built")) {
	for (const subpath of subpaths) {
		const specifier = subpath === "." ? pkg.name : `${pkg.name}/${subpath.slice(2)}`;
		const loaded = await import(specifier);
		console.log(`built ${specifier}: ${Object.keys(loaded).length} export(s)`);
	}
}

process.exit(failures === 0 ? 0 : 1);
