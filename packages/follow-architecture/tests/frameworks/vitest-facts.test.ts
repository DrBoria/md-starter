import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
import { createTsProject, loadSourceFile, collectCandidates, importNameModules } from "../../entities/ast";
import { classifyEntities } from "../../code-entities/classify";
import { loadArchitecture } from "../../main";
import { resetNotices, takeNotices } from "../../report/notices";
import * as frameworks from "../../frameworks";

// A test file is read like any other file — the `test` reader asks a different
// question of the same AST: which runner the module was written for, and what it
// declares. The facts live under `framework.test.*`, beside the component facts a
// `.tsx` test also carries: one namespace, several readers.

const candidatesOf = (code, rel = "a/cart.test.ts") => {
	const project = createTsProject();
	const sf = loadSourceFile(project, rel, code);
	const candidates = collectCandidates(sf, importNameModules(sf, ".", {}, [rel]), rel, ".");

	return frameworks.enrich(candidates, { rel, sf, text: code, repoRoot: "." });
};

const factsOf = (code, rel) => candidatesOf(code, rel).find((c) => c.framework?.test)?.framework.test;

describe("test reader — which runner, and what the file declares", () => {
	it("a vitest file names its runner and counts cases, asserts, hooks, snapshots and mocks", () => {
		const facts = factsOf(`import { beforeEach, describe, expect, it, vi } from "vitest";

describe("cart", () => {
	beforeEach(() => vi.clearAllMocks());
	it("adds an item", () => {
		vi.mock("./db");
		expect(1 + 1).toBe(2);
		expect("a").toMatchSnapshot();
	});
	it("removes an item", () => {
		expect(true).toBe(true);
	});
});`);

		expect(facts).toEqual({
			runner: "vitest",
			cases: 2,
			asserts: 3,
			// A snapshot match IS an assertion: the two questions are different ones.
			snapshots: 1,
			hooks: ["beforeEach"],
			mocks: 1,
		});
	});

	it("`@jest/globals` is the jest reading", () => {
		const facts = factsOf(`import { expect, test } from "@jest/globals";

test("works", () => {
	expect(1).toBe(1);
});`);

		expect(facts.runner).toBe("jest");
		expect(facts.cases).toBe(1);
		expect(facts.asserts).toBe(1);
	});

	it("a table-driven case is one case", () => {
		const facts = factsOf(`import { expect, it } from "vitest";

it.each([[1], [2]])("adds %i", (n) => {
	expect(n).toBeGreaterThan(0);
});`);

		expect(facts.cases).toBe(1);
		expect(facts.asserts).toBe(1);
	});

	it("every piece of the file carries the file's facts", () => {
		const candidates = candidatesOf(`import { expect, it } from "vitest";

const fixture = { a: 1 };
const helper = () => 2;

it("works", () => {
	expect(helper()).toBe(2 + fixture.a);
});`);
		const bearing = candidates.filter((c) => c.framework?.test);

		expect(bearing.length).toBeGreaterThan(1);
		expect(bearing.every((c) => c.framework.test.runner === "vitest")).toBe(true);
	});
});

describe("test reader — what is NOT a test file", () => {
	it("a TYPE-only import of a runner is not a test reading", () => {
		const candidates = candidatesOf(`import type { Mock } from "vitest";

export const double = (m: Mock) => m;`);

		expect(candidates.every((c) => c.framework?.test === undefined)).toBe(true);
	});

	it("a module that neither imports a runner nor calls one has no test facts", () => {
		const candidates = candidatesOf(`export const add = (a: number, b: number) => a + b;`, "a/math.ts");

		expect(candidates.every((c) => c.framework === undefined)).toBe(true);
	});
});

describe("test reader — an entity recognised by facts, not by folder", () => {
	const arch = loadArchitecture({
		nodes: [{ slug: "root", name: ".", children: ["**"] }],
		entities: [{ slug: "testCode", name: "test", infer: [{ framework: { test: { runner: { isSet: true } } } }] }],
	});

	const classify = (candidates) => classifyEntities(candidates, arch.entities ?? {}, arch).candidates;

	it("a vitest file outside `tests/` is recognised as test code", () => {
		const out = classify(
			candidatesOf(
				`import { expect, it } from "vitest";

it("works", () => {
	expect(1).toBe(1);
});`,
				"packages/components/card.stories.test.tsx",
			),
		);

		expect(out.some((c) => c.entity === "testCode")).toBe(true);
	});

	it("a module with a type-only runner import is not recognised as test code", () => {
		const out = classify(
			candidatesOf(
				`import type { Mock } from "vitest";

export const double = (m: Mock) => m;`,
				"packages/components/types.ts",
			),
		);

		expect(out.some((c) => c.entity === "testCode")).toBe(false);
	});
});

describe("test reader — the real tests of this repository", () => {
	// The engine's own suite is the largest real corpus at hand: a file that imports
	// `vitest` and calls `it` must read as a vitest file, through the same walk the
	// CLI uses.
	const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
	const rel = "packages/follow-architecture/tests/frameworks/styled-templates.test.ts";

	it(`${path.basename(rel)} is read as a vitest file`, () => {
		const project = createTsProject();
		const sf = loadSourceFile(project, path.join(repoRoot, rel), readFileSync(path.join(repoRoot, rel), "utf8"));
		const candidates = collectCandidates(sf, importNameModules(sf, repoRoot, {}, [rel]), rel, repoRoot);
		frameworks.enrich(candidates, { rel, sf, text: sf.getFullText(), repoRoot, importMap: new Map() });
		const facts = candidates.find((c) => c.framework?.test)?.framework.test;

		expect(facts.runner).toBe("vitest");
		expect(facts.cases).toBeGreaterThan(5);
		expect(facts.asserts).toBeGreaterThan(5);
		// `it`/`expect` are all this file writes; `describe` is a suite, not a case.
		expect(facts.hooks).toEqual([]);
	});
});

describe("facets — a reader that throws is isolated, and reported once", () => {
	it("a broken test reader leaves the file's facts to the others", () => {
		const original = frameworks.REGISTRY.test;
		frameworks.REGISTRY.test = () => ({
			id: "test",
			applies: () => true,
			enrich: () => {
				throw new Error("reader exploded");
			},
		});
		frameworks.resetFacets();
		resetNotices();

		try {
			const candidates = candidatesOf(`export const Card = () => <div className="flex" />;`, "a/card.tsx");
			const card = candidates.find((c) => c.framework?.jsx);

			// The file was still read: the component facts are the ones from before.
			expect(card.framework.id).toBe("react");
			expect(card.framework.jsx.map((j) => j.tag)).toEqual(["div"]);
			expect(takeNotices().some((line) => line.includes("test facts are incomplete for a/card.tsx"))).toBe(true);
		} finally {
			frameworks.REGISTRY.test = original;
			frameworks.resetFacets();
			resetNotices();
		}
	});
});
