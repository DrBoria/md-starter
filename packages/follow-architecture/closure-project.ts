"use strict";

// THE FILES A CHECK NEEDS BESIDE THE ONE IT IS ABOUT. A record answers for its own
// file's syntax, but two of the questions a check asks are answered elsewhere: a
// css value inside an object literal (the literal spreads a theme, names a token)
// and the type of a parameter. Asked from the file alone, a resolved value turns
// unresolved and a typed parameter turns `any` — a DIFFERENT answer, not a cheaper
// one. So a check with no record builds a project of the file and the files it
// reaches, instead of the whole repo (1811 files, 4.3 s on this tree — the whole
// reason the first check after an edit was slow).
//
// What the walk follows, all resolved through the scanned set:
//   statement  `import … from "x"`, `import type … from "x"`
//   re-export  `export { … } from "x"`, `export * from "x"`, `export * as ns from "x"`
//   dynamic    `import("x")`
//   require    `require("x")`, `import x = require("x")`
// What it does NOT follow:
//   a module outside the scanned set (node_modules, an ignored folder) — a type
//   that resolves only THROUGH another package's node_modules stays unresolved
//   here while the whole-repo project answers it (one file of this tree);
//   `extends`/`implements` written without an import — reading those needs the
//   checker's symbol resolution, which depends on the project being complete,
//   which is the thing being built.
//
// The repo's own type declarations come along: without them a partial program has
// no globals at all (`Map`, `process` resolve to `any`) and the facts change.
//
// Nothing is cached: the project is built from the files as they are on disk, so a
// file saved between two checks is read again — the project cannot answer for text
// nobody saved.

import * as fs from "node:fs";
import * as path from "node:path";
import { createTsProject, loadSourceFile } from "./entities/ast";
import { SK } from "./entities/ast/tree";
import { resolveImport, toRel } from "./utils/imports";
import type { Project, SourceFile } from "ts-morph";
import type { Arch } from "./entities/architecture";

// The repo's own declarations, which a partial program needs for the globals the
// whole-repo one gets from its size.
const TYPE_SUFFIX = ".d.ts";

// `require("x")` as `import x = require("x")` spells it: the reference is the
// call itself, so the module is the string inside it.
const REQUIRE_CALL = /^require\(\s*(["'])(.*)\1\s*\)$/;

// One file's dependencies, by the spots that name a module. A specifier that
// resolves outside the scanned set is not a file this walk may add.
const sourcesOf = (sf: SourceFile): string[] => [
	...sf.getImportDeclarations().map((imp) => imp.getModuleSpecifierValue()),
	...sf
		.getExportDeclarations()
		.map((exp) => exp.getModuleSpecifierValue())
		.filter((source): source is string => source !== undefined),
	...sf
		.getDescendantsOfKind(SK.CallExpression)
		.filter((call) => {
			const callee = call.getExpression();

			return callee.getKind() === SK.ImportKeyword || (callee.getKind() === SK.Identifier && callee.getText() === "require");
		})
		.map((call) => call.getArguments()[0])
		.filter((arg) => arg !== undefined && arg.getKind() === SK.StringLiteral)
		.map((arg) => arg.getText().slice(1, -1)),
	...sf
		.getDescendantsOfKind(SK.ImportEqualsDeclaration)
		.map((decl) => decl.getModuleReference().getText())
		.map((text) => REQUIRE_CALL.exec(text)?.[2] ?? "")
		.filter((source) => source !== ""),
];

const readOne = (project: Project, abs: string): SourceFile | null => {
	try {
		return loadSourceFile(project, abs, fs.readFileSync(abs, "utf8"));
	} catch {
		// A file that cannot be read is missing from this project, exactly as it is
		// missing from the whole-repo answer the run states a notice about.
		return null;
	}
};

const openClosure = (abs: string, arch: Pick<Arch, "repoRoot" | "aliases">, repoFiles: string[]): Project => {
	const repoRoot = arch.repoRoot ?? ".";
	const project = createTsProject({ repoRoot, aliases: arch.aliases });
	const types = repoFiles.filter((rel) => rel.endsWith(TYPE_SUFFIX)).map((rel) => path.join(repoRoot, rel));
	const pending = [abs, ...types];
	const seen = new Set<string>();
	while (pending.length > 0) {
		const one = pending.pop();
		if (one === undefined || seen.has(one)) continue;
		seen.add(one);
		const sf = readOne(project, one);
		if (sf === null) continue;
		const ctx = { repoRoot, rel: toRel(repoRoot, one), aliases: arch.aliases, repoFiles };
		for (const source of sourcesOf(sf)) {
			const rel = resolveImport(sf, source, ctx);
			if (rel !== null) pending.push(path.join(repoRoot, rel));
		}
	}

	return project;
};

export { openClosure };
