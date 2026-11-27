import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildArchitecture } from "../../main";
import { createTsProject, loadSourceFile } from "../../entities/ast";
import { endRun, openRun } from "../../scan-run";
import { sweep } from "../../usage-sweep";
import { usageFact } from "../../entities/ast/usage";
import { isExported } from "../../entities/ast/tree";
import { repoRelative } from "../../entities/ast/file";

// The usage pass asks one question per candidate — "who uses this name" — and the
// language service answers each by searching the program again. `usage-sweep`
// answers the same question from a single walk over the bound symbols, and the two
// must agree: a different answer is a different report. The walk is also allowed to
// decline (a class member is answered across the type hierarchy), and declining is
// not an answer — the caller asks exactly instead.

const FILES = {
	"src/a.ts": `export const Text = "a";\nexport const Alone = "b";\nexport function helper(): number {\n\treturn 1;\n}\n`,
	"src/re.ts": `export { Text as Body } from "./a";\n`,
	"src/b.ts": `import { helper } from "./a";\n\nexport const useIt = (): number => helper();\n`,
	"src/members.ts": `export class Emitter {\n\temit(): void {\n\t\tsetTimeout(() => undefined, 0);\n\t}\n}\n\nexport interface Sink {\n\temit(): void;\n}\n`,
};

describe("the usage sweep", () => {
	let root: string;
	let project: ReturnType<typeof createTsProject>;
	let walk: ReturnType<typeof sweep>;

	const sourceOf = (rel: string) => {
		const sf = project.getSourceFile(path.join(root, rel));
		if (sf === undefined) throw new Error(`no source file for ${rel}`);

		return sf;
	};

	// The declaration itself, not its name token: that is what a record keeps.
	const declarationOf = (rel: string, kind: string, name: string) => {
		const found = sourceOf(rel)
			.getDescendants()
			.find((each) => each.getKindName() === kind && each.getText().includes(name));
		if (found === undefined) throw new Error(`no ${kind} ${name} in ${rel}`);

		return found;
	};

	const symbolOf = (rel: string, kind: string, name: string) => {
		const symbol = declarationOf(rel, kind, name).getSymbol()?.compilerSymbol;
		if (symbol === undefined) throw new Error(`no symbol for ${name}`);

		return symbol;
	};

	const answerFor = (rel: string, kind: string, name: string) => walk.references(symbolOf(rel, kind, name), rel, name);

	beforeAll(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-sweep-"));
		for (const [rel, text] of Object.entries(FILES)) {
			fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
			fs.writeFileSync(path.join(root, rel), text);
		}
		const arch = buildArchitecture({ nodes: { root: { slug: "root", name: ".", children: ["**"] } }, entities: [], rules: [] });
		arch.repoRoot = root;
		const files = Object.keys(FILES);
		openRun({ repoRoot: root, arch, absFiles: files.map((rel) => path.join(root, rel)) });
		project = createTsProject({ repoRoot: root });
		for (const rel of files) loadSourceFile(project, path.join(root, rel), fs.readFileSync(path.join(root, rel), "utf8"));
		walk = sweep(project.getProgram().compilerObject, root);
	});

	afterAll(() => {
		endRun();
		fs.rmSync(root, { recursive: true, force: true });
	});

	it("counts the uses of a name exactly as the checker does", () => {
		const node = declarationOf("src/a.ts", "FunctionDeclaration", "helper");
		const exact = usageFact(node, sourceOf("src/a.ts"), {
			exported: isExported(node),
			relOf: (p) => repoRelative(p, root) ?? p,
		});
		// An import specifier and the call it enables are two writes of the name.
		expect(answerFor("src/a.ts", "FunctionDeclaration", "helper")).toStrictEqual({
			total: 2,
			outside: 2,
			files: ["src/b.ts"],
			usedIn: ["src/b.ts"],
		});
		expect(answerFor("src/a.ts", "FunctionDeclaration", "helper")).toStrictEqual(exact.references);
	});

	it("declines a member, whose answer lives in the type hierarchy", () => {
		expect(answerFor("src/members.ts", "MethodDeclaration", "emit")).toBeNull();
	});

	it("declines a name re-exported under another name", () => {
		// `export { Text as Body }` is one specifier and two spellings of the name,
		// and the language service counts the spelling as well as the token: the walk
		// sees fewer writes than the checker reports, so it does not answer.
		expect(answerFor("src/a.ts", "VariableDeclaration", "Text")).toBeNull();
	});

	it("answers a name nobody uses with no uses at all", () => {
		// The declaration is the only occurrence, so there is nothing to count — an
		// answer a rule reads as "used nowhere", not a missing one.
		expect(answerFor("src/a.ts", "VariableDeclaration", "Alone")).toStrictEqual({ total: 0, outside: 0, files: [], usedIn: [] });
	});
});
