import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "styled-components";

import { loadArchitecture } from "../../main";
import { createTsProject } from "../../entities/ast";
import { checkFile } from "../../pipeline";
import { resetObserved } from "../../report/observed";
import { collectOverviewData } from "../../report/user-report/data/collect";
import { GraphScreen } from "../../report/user-report/src/screens/GraphScreen";
import { GraphPane } from "../../report/user-report/src/screens/graph-screen/panes";
import { theme } from "../../report/user-report/src/theme";
import type { OverviewData } from "../../entities/overview/data";
import type { EntityNode } from "../../entities/overview/graph";

// THE SCREEN ITSELF, without a browser: the Graph tab must never show a bare
// "0 nodes · 0 edges" rectangle. Every entity that has code gets its own box and
// a badge with real numbers; an entity (or a filter) with no relation gets a
// sentence that says so. On the commit before the fix this file fails on the
// badge and on the status line — that is the owner's complaint, rendered.

const REPO = "/home/legion/Documents/fun/md-starter";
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

const render = (element: React.ReactElement): string =>
	renderToStaticMarkup(React.createElement(ThemeProvider, { theme }, element));

const badgeOf = (html: string): { entities: number; relations: number } => {
	const found = /(\d+) entit(?:y|ies) · (\d+) relation/.exec(html);
	return { entities: Number(found?.[1] ?? 0), relations: Number(found?.[2] ?? 0) };
};

const statusOf = (html: string): { nodes: number; edges: number } => {
	const found = /(\d+) nodes · (\d+) edges/.exec(html);
	return { nodes: Number(found?.[1] ?? 0), edges: Number(found?.[2] ?? 0) };
};

const node = (slug: string, name: string): EntityNode => ({
	slug,
	name,
	paths: [],
	places: [],
	note: null,
	fileCount: 0,
});

const state = {} as { data: OverviewData; all: string[] };

beforeAll(() => {
	resetObserved();
	const arch = loadArchitecture(path.join(REPO, "architecture.yaml"));
	arch.repoRoot = REPO;
	const project = createTsProject({ repoRoot: REPO, aliases: arch.aliases ?? {} });
	state.all = [];
	const walk = (dir: string): void => {
		for (const entry of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
			if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) continue;
			const rel = dir ? `${dir}/${entry.name}` : entry.name;
			if (entry.isDirectory()) walk(rel);
			else if (/\.tsx?$/.test(entry.name)) state.all.push(rel);
		}
	};
	walk("");
	for (const rel of FILES) checkFile(path.join(REPO, rel), arch, project, state.all, new Map());
	state.data = collectOverviewData({
		arch,
		findings: [],
		orphans: [],
		files: FILES,
		repoFiles: state.all,
		repoRoot: REPO,
		architecturePath: path.join(REPO, "architecture.yaml"),
		project,
		generatedAt: "2026-01-01T00:00:00.000Z",
	});
}, 120000);

describe("the Graph screen draws every entity that has code", () => {
	it("shows the entity's own box, real numbers and a non-empty canvas", () => {
		const drawn = (state.data.entities ?? []).filter((e) => e.exampleCount > 0);
		expect(drawn.length).toBeGreaterThan(5);
		const broken: string[] = [];
		for (const entity of drawn) {
			const html = render(React.createElement(GraphScreen, { data: state.data, params: { entity: entity.slug } }));
			const badge = badgeOf(html);
			const status = statusOf(html);
			const box = html.includes(`data-node="${entity.slug}"`);
			if (!box || badge.entities < 1 || badge.relations < 1 || status.nodes < 1 || status.edges < 1) {
				broken.push(`${entity.slug}: box=${box} badge=${badge.entities}·${badge.relations} canvas=${status.nodes}·${status.edges}`);
			}
		}
		expect(broken).toEqual([]);
	});

	it("draws the number of places on the arrows, not just the kind", () => {
		const html = render(React.createElement(GraphScreen, { data: state.data, params: { entity: "constant" } }));
		expect(html).toMatch(/×\d+/);
	});

	it("labels a kind ONCE per box, with the count of all its arrows", () => {
		const html = render(React.createElement(GraphScreen, { data: state.data, params: { entity: "constant" } }));
		const ids = [...html.matchAll(/data-ribbon="([^"]+)"/g)].map((m) => m[1]);
		expect(ids.length).toBeGreaterThan(0);
		// One pill per (box, kind) — both directions and both sides in one, so the
		// identity never repeats.
		expect(new Set(ids).size).toBe(ids.length);
		// And it is the BOX's number, not one arrow's: `typeImport ×21`.
		expect(html).toMatch(/[a-zA-Z]+ ×\d+/);
		// Two ends per arrow, but fewer pills than that: the arrows of one kind share.
		expect(ids.length).toBeLessThan(statusOf(html).edges * 2);
	});
});

describe("with nothing to draw the screen says why", () => {
	const empty = (): React.ReactElement =>
		React.createElement(GraphPane, {
			entitySlug: "data",
			entityName: "data record",
			entityEdges: [],
			edges: [],
			entityGraphNodes: [node("data", "data record")],
			kinds: [],
			kind: "all",
			counts: new Map<string, number>(),
			colors: {},
			focus: null,
			showAll: false,
			onKind: () => undefined,
			onFocus: () => undefined,
			onShowAll: () => undefined,
		});

	it("keeps the entity's box and explains that no relation touches it", () => {
		const html = render(empty());
		expect(html).toContain('data-node="data"');
		expect(html).toContain("No relation touches data record in this scan:");
		expect(badgeOf(html)).toEqual({ entities: 1, relations: 0 });
	});

	it("explains an empty filter instead of an empty canvas", () => {
		const html = render(React.createElement(GraphScreen, { data: state.data, params: { entity: "constant", kind: "mutate" } }));
		expect(html).toContain('data-node="constant"');
		expect(html).toMatch(/No mutate relation touches .* in this scan — clear the filter/);
	});
});
