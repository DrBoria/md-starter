import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { main } from "../../main";
import { normalizeEntities } from "../../code-entities/entities";

// Entities compose by NAMING each other in `infer` — no `extend` keyword, no
// second definition list. An entity's `in` may name several homes, so a design
// that allows the same kind of code in two places states it once.
const ARCH = JSON.stringify({
	nodes: {
		src: { slug: "src", name: "src", children: ["**"] },
		probes: { slug: "probes", entity: "probe", name: "probes", parent: "src", children: ["**"] },
		helpers: { slug: "helpers", entity: "probe", name: "helpers", parent: "src", children: ["**"] },
	},
	entities: [
		{
			slug: "probe",
			infer: [{ kind: { own: { is: { equals: "ArrowFunction" } } } }],
			report: { message: "probe hit: {what}" },
		},
		{ slug: "spy", name: "spy", infer: ["probe", { name: { startsWith: "spy" } }] },
	],
	rules: [],
});

let root;

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-entity-refs-"));
	fs.writeFileSync(path.join(root, "architecture.json"), ARCH);
	for (const dir of ["src", "src/probes", "src/helpers"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
	fs.writeFileSync(path.join(root, "src", "hit.ts"), "export const go = () => 1;\n");
	fs.writeFileSync(path.join(root, "src", "probes", "ok.ts"), "export const fine = () => 2;\n");
	fs.writeFileSync(path.join(root, "src", "helpers", "also-ok.ts"), "export const fine2 = () => 3;\n");
});

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

const run = (argv) => {
	let printed = "";
	const orig = console.log;
	console.log = (s) => {
		printed += `${s}\n`;
	};
	let code = 0;
	const prevCwd = process.cwd();
	process.chdir(root);
	try {
		code = main(argv);
	} finally {
		process.chdir(prevCwd);
		console.log = orig;
	}
	return { code, printed };
};

describe("entity composition", () => {
	it("normalizes a bare string in `infer` into an entity reference", () => {
		const entities = normalizeEntities([
			{ slug: "base", infer: [] },
			{ slug: "narrow", infer: ["base", { lines: { gt: 3 } }] },
		]);
		expect(entities.narrow.infer).toEqual([{ entity: { equals: "base" } }, { lines: { gt: 3 } }]);
	});

	it("rejects a reference to an entity that does not exist", () => {
		expect(() => normalizeEntities([{ slug: "a", infer: ["nope"] }])).toThrow(/unknown entity `nope`/);
	});

	it("rejects an action without a where (no silent typos)", () => {
		expect(() => normalizeEntities([{ slug: "a", actions: { bogus: 1 } }])).toThrow(/must be an object with `where`/);
		expect(() => normalizeEntities([{ slug: "a", actions: { import: {} } }])).toThrow(/has no `where`/);
	});

	it("rejects an action that names a fact class the engine cannot see", () => {
		expect(() => normalizeEntities([{ slug: "a", actions: { emit: { where: ["a"], of: "broadcast" } } }])).toThrow(
			/the fact layer produces import \| export \| declare \| call \| mutate \| assign \| read \| typeImport/,
		);
	});

	it("rejects an action key it does not implement", () => {
		expect(() => normalizeEntities([{ slug: "a", actions: { import: { where: ["a"], byName: true } } }])).toThrow(
			/is not an action key/,
		);
	});

	it("accepts a custom action name mapped onto a fact class", () => {
		const entities = normalizeEntities([{ slug: "a", actions: { emit: { where: ["a"], of: "call" } } }]);
		expect(entities.a.actions.emit.of).toBe("call");
	});

	it("keeps the order of entities and gives them no location of their own", () => {
		const entities = normalizeEntities([
			{
				slug: "storeModel",
				name: "store model",
				infer: [{ kind: { own: { is: { equals: "VariableDeclaration" } } } }],
			},
			{ slug: "action", name: "action" },
		]);
		expect(Object.keys(entities)).toEqual(["storeModel", "action"]);
		// An entity says WHAT code is; the node that holds it says WHERE — so an entity
		// carries no path of its own, and an entity-level `where` is an error.
		expect(entities.action.where).toBeUndefined();
		expect(() => normalizeEntities([{ slug: "a", where: [{ node: "x" }] }])).toThrow(
			/an entity says WHAT code is, a node says WHERE/,
		);
	});

	it("reports an entity declared outside ALL of its homes, and stays silent inside any", () => {
		const { printed, code } = run([
			"--config",
			path.join(root, "architecture.json"),
			"--check",
			"--files",
			"src/hit.ts",
			"src/probes/ok.ts",
			"src/helpers/also-ok.ts",
		]);
		expect(code).toBe(1);
		expect(printed).toContain("probe hit: go");
		expect(printed).not.toContain("probe hit: fine");
		expect(printed).not.toContain("probe hit: fine2");
	});
});
