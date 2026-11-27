import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	createTsProject,
	loadSourceFile,
	collectFileFacts,
	collectCandidates,
	importNameModules,
	type Candidate,
} from "../../entities/ast";

// THE PROGRAM'S RESOLUTION HOST decides which module a name points at. It
// refuses packages (`node_modules`), because a dependency's `.d.ts` describes a
// library, not a relation the architecture can describe — leaving them out is
// what makes the whole-repo program small. Three things must NOT be refused:
// repo files, the compiler's own library, and AMBIENT `@types` (`console`,
// `process`, the JSX runtime), which no import resolves yet every file's facts
// are written in.
//
// These tests guard the other side of that choice: a type declared in a
// NEIGHBOURING REPO FILE still answers as itself, at every checker point the
// fact layer has — heritage (`heritage.ts`), a written value's declared file
// (`assignments-tagged.ts`), cross-file references (`usage.ts`) — and a
// package's declarations never enter the program at all.
const TYPES = `
export class Base {
	readonly tag = "base";
	shape(): { value: number } {
		return { value: 1 };
	}
}
export type Amount = { value: number };
export const makeAmount = (value: number): Amount => ({ value });
`;

const FILES = ["src/types.ts", "src/use.ts", "src/app.ts"];

const factsOf = (code: string, extra: Record<string, string> = {}) => {
	const project = createTsProject();
	loadSourceFile(project, "src/types.ts", TYPES);
	for (const [rel, text] of Object.entries(extra)) loadSourceFile(project, rel, text);
	const sf = loadSourceFile(project, "src/use.ts", code);
	const importMap = importNameModules(sf, ".", {}, FILES);

	return collectFileFacts(sf, {
		rel: "src/use.ts",
		repoFiles: FILES,
		aliases: {},
		repoRoot: ".",
		candidates: collectCandidates(sf, importMap, "src/use.ts", "."),
	});
};

// A name yields more than one candidate shape (a declaration and its arrow, a
// variable and its function); the fact asked for lives on one of them.
const withFacts = (facts: { candidates: Candidate[] }, name: string, has: (c: Candidate) => boolean) =>
	facts.candidates.filter((c) => c.name === name).find(has);

describe("repo types: a neighbour's declaration answers as itself", () => {
	it("heritage: a class extending an imported base class names the base", () => {
		const facts = factsOf(`
			import { Base } from "./types";
			export class Derived extends Base { extra(): number { return 2; } }
		`);

		expect(withFacts(facts, "Derived", (c) => c.extends != null)?.extends).toBe("Base");
	});

	it("writes: a field typed by a neighbour's alias names that file", () => {
		const facts = factsOf(`
			import { type Amount } from "./types";
			export const bump = (state: Amount): void => { state.value = 1; };
		`);
		const write = withFacts(facts, "bump", (c) => (c.assignments ?? []).length > 0)?.assignments.find(
			(a) => a.target === "state.value",
		);

		expect(write).toBeDefined();
		expect(String(write?.type)).toContain("src/types.ts");
	});

	it("references: a call from another repo file counts as a use", () => {
		const facts = factsOf(
			`import { makeAmount } from "./types";
			export const doubled = (value: number): number => makeAmount(value).value * 2;`,
			{ "src/app.ts": 'import { doubled } from "./use";\nexport const shown = doubled(2);\n' },
		);
		const references = withFacts(facts, "doubled", (c) => c.references != null)?.references;

		expect(references?.total ?? 0).toBeGreaterThan(0);
		expect(references?.usedIn ?? []).toContain("src/app.ts");
	});
});

describe("dependencies: a package's declarations never enter the program", () => {
	it("a package import is not loaded, a neighbouring repo file is", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-repo-types-"));
		try {
			fs.mkdirSync(path.join(root, "node_modules", "stub"), { recursive: true });
			fs.writeFileSync(
				path.join(root, "node_modules", "stub", "index.d.ts"),
				"export declare const answer: number;\n",
			);
			fs.writeFileSync(
				path.join(root, "node_modules", "stub", "package.json"),
				JSON.stringify({ name: "stub", types: "index.d.ts" }),
			);
			fs.mkdirSync(path.join(root, "src"), { recursive: true });
			const dep = path.join(root, "src", "dep.ts");
			const app = path.join(root, "src", "app.ts");
			fs.writeFileSync(dep, "export const base = 1;\n");
			fs.writeFileSync(app, 'import { answer } from "stub";\nimport { base } from "./dep";\nexport const used = answer + base;\n');

			const project = createTsProject({ repoRoot: root });
			const sf = loadSourceFile(project, app, fs.readFileSync(app, "utf8"));
			// The program is built on the first type question — the same place the
			// whole-repo run materialises it.
			sf.getDescendants()[1]?.getType();
			const files = project
				.getProgram()
				.compilerObject.getSourceFiles()
				.map((file) => file.fileName);
			// The compiler's library and the ambient `@types` both sit under
			// `node_modules`; a dependency is anything there that is neither.
			const deps = files.filter(
				(file) =>
					file.includes("node_modules") &&
					!file.includes("/typescript/lib/lib.") &&
					!file.includes("/node_modules/@types/"),
			);

			expect(deps).toStrictEqual([]);
			expect(files.some((file) => file.endsWith(path.join("src", "dep.ts")))).toBe(true);
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});
});
