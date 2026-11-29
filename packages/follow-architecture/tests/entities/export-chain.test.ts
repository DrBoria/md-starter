import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTsProject, loadSourceFile, collectFileFacts } from "../../entities/ast";
import { EDGE_FACTS } from "../../entities/kinds";

// A named import is judged where its NAME is declared, not at the barrel that
// passes the name on: `import { codeEditor } from "@md-code/styles"` must reach
// `packages/styles/themes/editor.ts`. These tests pin the walk itself — one
// barrel, N barrels, `export { default as X }`, `export *`, a cycle, a name
// nobody declares — and the edge each one produces.

const aliases = { "@app": "src/index.ts" };

const write = (root: string, rel: string, text: string): void => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, text);
};

const makeRepo = (files: Record<string, string>) => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-chain-"));
	for (const [rel, text] of Object.entries(files)) write(root, rel, text);
	const project = createTsProject({ repoRoot: root, aliases });
	const repoFiles = Object.keys(files).sort();
	const factsOf = (rel: string, barrelDepth?: number) => {
		const abs = path.join(root, rel);
		const sf = loadSourceFile(project, abs, fs.readFileSync(abs, "utf8"));

		return collectFileFacts(sf, { rel, repoFiles, aliases, repoRoot: root, candidates: [], project, barrelDepth });
	};
	const edgesOf = (rel: string, kind = "import", barrelDepth?: number) =>
		EDGE_FACTS[kind]({ ...factsOf(rel, barrelDepth), repoFiles });

	return { root, project, repoFiles, factsOf, edgesOf };
};

describe("ast/export-chain — a named import reaches the declaring file", () => {
	it("walks a chain of ONE barrel", () => {
		const repo = makeRepo({
			"src/index.ts": `export { codeEditor } from "./editor";\n`,
			"src/editor.ts": `export const codeEditor = 1;\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		expect(repo.factsOf("src/use.ts").imports[0].declaring).toEqual(["src/editor.ts"]);
		expect(repo.edgesOf("src/use.ts").map((e) => [e.path, e.what])).toEqual([
			["src/editor.ts", "imports `codeEditor` of `src/editor.ts`"],
		]);
	});

	it("walks a chain of TWO barrels", () => {
		const repo = makeRepo({
			"src/index.ts": `export { codeEditor } from "./themes";\n`,
			"src/themes/index.ts": `export { codeEditor } from "./editor";\n`,
			"src/themes/editor.ts": `export const codeEditor = 1;\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		expect(repo.edgesOf("src/use.ts").map((e) => e.path)).toEqual(["src/themes/editor.ts"]);
	});

	it("walks a chain of N barrels, one edge per declaring file", () => {
		const repo = makeRepo({
			"src/index.ts": `export { a } from "./l1";\nexport { b } from "./l1";\nexport { c } from "./l2";\n`,
			"src/l1/index.ts": `export { a } from "./a";\nexport { b } from "./b";\n`,
			"src/l1/a.ts": `export const a = 1;\n`,
			"src/l1/b.ts": `export const b = 2;\n`,
			"src/l2/index.ts": `export { c } from "./c";\n`,
			"src/l2/c.ts": `export const c = 3;\n`,
			"src/use.ts": `import { a, b, c } from "./index";\n`,
		});

		const edges = repo.edgesOf("src/use.ts");
		expect(edges.map((e) => e.path).sort()).toEqual(["src/l1/a.ts", "src/l1/b.ts", "src/l2/c.ts"]);
		expect(edges.map((e) => e.what).sort()).toEqual([
			"imports `a` of `src/l1/a.ts`",
			"imports `b` of `src/l1/b.ts`",
			"imports `c` of `src/l2/c.ts`",
		]);
	});

	it("follows `export { default as X }` to the file that defaults it", () => {
		const repo = makeRepo({
			"src/index.ts": `export { default as codeEditor } from "./editor";\n`,
			"src/editor.ts": `const codeEditor = 1;\nexport default codeEditor;\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		expect(repo.factsOf("src/use.ts").imports[0].declaring).toEqual(["src/editor.ts"]);
	});

	it("finds a name in a star re-export", () => {
		const repo = makeRepo({
			"src/index.ts": `export * from "./themes";\n`,
			"src/themes/index.ts": `export * from "./editor";\n`,
			"src/themes/editor.ts": `export const codeEditor = 1;\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		expect(repo.edgesOf("src/use.ts").map((e) => e.path)).toEqual(["src/themes/editor.ts"]);
	});

	it("keeps the barrel as the target for `import * as ns`", () => {
		const repo = makeRepo({
			"src/index.ts": `export { codeEditor } from "./editor";\n`,
			"src/editor.ts": `export const codeEditor = 1;\n`,
			"src/use.ts": `import * as themes from "./index";\n`,
		});

		expect(repo.factsOf("src/use.ts").imports[0].declaring).toBeUndefined();
		expect(repo.edgesOf("src/use.ts").map((e) => e.path)).toEqual(["src/index.ts"]);
	});

	it("stops on a cycle of barrels and leaves the target at the module", () => {
		const repo = makeRepo({
			"src/index.ts": `export { codeEditor } from "./a";\n`,
			"src/a.ts": `export { codeEditor } from "./b";\n`,
			"src/b.ts": `export { codeEditor } from "./index";\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		expect(repo.factsOf("src/use.ts").imports[0].declaring).toEqual([null]);
		expect(repo.edgesOf("src/use.ts").map((e) => e.path)).toEqual(["src/index.ts"]);
	});

	it("leaves the target at the module when no file declares the name", () => {
		const repo = makeRepo({
			"src/index.ts": `export { somethingElse } from "./editor";\n`,
			"src/editor.ts": `export const somethingElse = 1;\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		expect(repo.edgesOf("src/use.ts").map((e) => e.path)).toEqual(["src/index.ts"]);
	});

	it("walks a type import the same way", () => {
		const repo = makeRepo({
			"src/index.ts": `export type { Theme } from "./types";\n`,
			"src/types.ts": `export type Theme = { a: 1 };\n`,
			"src/use.ts": `import type { Theme } from "./index";\n`,
		});

		expect(repo.edgesOf("src/use.ts", "typeImport").map((e) => e.path)).toEqual(["src/types.ts"]);
	});

	it("walks a facade re-export (`export { a } from`) to the declaring file", () => {
		const repo = makeRepo({
			"src/facade.ts": `export { codeEditor } from "./index";\n`,
			"src/index.ts": `export { codeEditor } from "./editor";\n`,
			"src/editor.ts": `export const codeEditor = 1;\n`,
		});

		expect(repo.edgesOf("src/facade.ts", "export").map((e) => e.path)).toEqual(["src/editor.ts"]);
	});

	it("stops at the module when the chain is deeper than `limits.barrelDepth`", () => {
		const repo = makeRepo({
			"src/index.ts": `export { codeEditor } from "./themes";\n`,
			"src/themes/index.ts": `export { codeEditor } from "./editor";\n`,
			"src/themes/editor.ts": `export const codeEditor = 1;\n`,
			"src/use.ts": `import { codeEditor } from "./index";\n`,
		});

		// Two hops reach the declaring file; a budget of one stops at the LAST barrel
		// it was allowed to open, so the edge stays where the walk gave up.
		expect(repo.factsOf("src/use.ts", 2).imports[0].declaring).toEqual(["src/themes/editor.ts"]);
		expect(repo.factsOf("src/use.ts", 1).imports[0].declaring).toEqual([null]);
		expect(repo.edgesOf("src/use.ts", "import", 1).map((e) => e.path)).toEqual(["src/index.ts"]);
	});

	it("resolves an aliased specifier (tsconfig paths from the YAML)", () => {
		const repo = makeRepo({
			"src/index.ts": `export { codeEditor } from "./editor";\n`,
			"src/editor.ts": `export const codeEditor = 1;\n`,
			"src/use.ts": `import { codeEditor } from "@app";\n`,
		});

		expect(repo.edgesOf("src/use.ts").map((e) => e.path)).toEqual(["src/editor.ts"]);
	});
});
