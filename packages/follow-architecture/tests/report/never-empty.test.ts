import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

import { loadArchitecture } from "../../main";
import { createTsProject } from "../../entities/ast";
import { checkFile } from "../../pipeline";
import { resetObserved } from "../../report/observed";
import { collectOverviewData } from "../../report/user-report/data/collect";
import type { OverviewData } from "../../entities/overview/data";

// THE REGRESSION (owner's report): the Graph tab said "0 nodes · 0 edges" for most
// entities — `data record`, `handler`, `pure function`, `theme`, `barrel`, … —
// because the arrows were built from the CONFIG's declared rules only, and the
// config declares rules for a handful of entities. A real scan of real files must
// give every entity that has code a graph: arrows from what the scan JUDGED.
// On the commit before the fix this file fails: `access.observed` is absent and
// `data`/`handler`/`pureFunction` have no arrows at all.

const REPO = "/home/legion/Documents/fun/md-starter";

// One real file (or a few) per entity that had no graph, chosen across packages so
// the entities are exercised in their real homes: a theme, its tokens, an atom, a
// molecule, a section and its board, a barrel, a test, the report's own data layer.
const FILES = [
	"packages/styles/index.ts",
	"packages/styles/ThemeProviderWrapper.tsx",
	"packages/styles/themes/editor.ts",
	"packages/styles/themes/tokens/base/colors.ts",
	"packages/components/atoms/Avatar/index.tsx",
	"packages/components/molecules/Badge/index.tsx",
	"packages/sections/default/data-display/ConnectionsGraph/index.tsx",
	"packages/sections/default/data-display/ConnectionsGraph/board/index.tsx",
	"packages/sections/default/data-display/CodeDiff/tests/model/config.test.ts",
	"packages/follow-architecture/report/observed.ts",
	"packages/follow-architecture/report/user-report/data/graph.ts",
	"packages/follow-architecture/report/user-report/src/screens/GraphScreen.tsx",
];

// Every source file of the repo: `external` is a repoFiles question, and a
// truncated list would make every import look like a library's.
const repoFiles = (): string[] => {
	const out: string[] = [];
	const walk = (dir: string): void => {
		for (const entry of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
			if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) continue;
			const rel = dir ? `${dir}/${entry.name}` : entry.name;
			if (entry.isDirectory()) walk(rel);
			else if (/\.tsx?$/.test(entry.name)) out.push(rel);
		}
	};
	walk("");

	return out;
};

const state = {} as { data: OverviewData };

beforeAll(() => {
	resetObserved();
	const arch = loadArchitecture(path.join(REPO, "architecture.yaml"));
	arch.repoRoot = REPO;
	const project = createTsProject({ repoRoot: REPO, aliases: arch.aliases ?? {} });
	const all = repoFiles();
	for (const rel of FILES) checkFile(path.join(REPO, rel), arch, project, all, new Map());
	state.data = collectOverviewData({
		arch,
		findings: [],
		orphans: [],
		files: FILES,
		repoFiles: all,
		repoRoot: REPO,
		architecturePath: path.join(REPO, "architecture.yaml"),
		project,
		generatedAt: "2026-01-01T00:00:00.000Z",
	});
});

const arrowsOf = (slug: string): number =>
	(state.data.access.entityEdges ?? []).filter((e) => e.from === slug || e.to === slug).length;

const observedOf = (): NonNullable<OverviewData["access"]["observed"]> => state.data.access.observed ?? [];

describe("a real scan gives every entity a graph", () => {
	it("aggregates observed relations with numbers and examples", () => {
		const rows = observedOf();
		expect(rows.length).toBeGreaterThan(0);
		for (const row of rows) {
			expect(row.count).toBeGreaterThan(0);
			expect(row.sample.file).toMatch(/\.tsx?$/);
			expect(row.sample.line).toBeGreaterThan(0);
			expect(row.sample.sentence.length).toBeGreaterThan(0);
		}
		// one row per pair — the counts are summed, not repeated
		const keys = rows.map((r) => `${r.kind}|${r.from}|${r.to}`);
		expect(new Set(keys).size).toBe(keys.length);
	});

	it("gives an arrow to every entity that has code in the scan", () => {
		const withCode = state.data.entities.filter((e) => e.exampleCount > 0);
		expect(withCode.length).toBeGreaterThan(10);
		const empty = withCode.filter((e) => arrowsOf(e.slug) === 0).map((e) => `${e.slug} (${e.exampleCount})`);
		expect(empty).toEqual([]);
	});

	it("gives the entities the owner named their arrows back", () => {
		for (const slug of ["data", "handler", "pureFunction", "constant", "sharedTypes", "styleBlock", "atom", "molecule", "section", "testCode", "barrel", "theme"]) {
			const row = observedOf().filter((r) => r.to === slug).length;
			const out = observedOf().filter((r) => r.from === slug).length;
			expect({ slug, arrows: row + out }).not.toEqual({ slug, arrows: 0 });
			expect(arrowsOf(slug)).toBeGreaterThan(0);
		}
	});

	it("draws `data record` as importing code reads it, and `atom` as imported", () => {
		const reads = observedOf().filter((r) => r.kind === "read" && r.to === "data");
		expect(reads.length).toBeGreaterThan(0);
		const intoAtom = observedOf().filter((r) => r.kind === "import" && r.to === "atom");
		expect(intoAtom.some((r) => r.from === "molecule" || r.from === "section")).toBe(true);
	});

	it("only draws arrows between entities the canvas can place", () => {
		const known = new Set((state.data.access.entityNodes ?? []).map((n) => n.slug));
		const unknown = (state.data.access.entityEdges ?? []).filter((e) => !known.has(e.from) || !known.has(e.to));
		expect(unknown.map((e) => `${e.from}->${e.to}`)).toEqual([]);
	});
});
