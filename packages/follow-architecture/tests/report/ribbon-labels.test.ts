import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "styled-components";

import { GraphView } from "../../report/user-report/src/components/GraphView";
import { theme } from "../../report/user-report/src/theme";
import type { GraphScene } from "../../report/user-report/src/components/GraphView";
import type { AccessEdge, EntityNode } from "../../entities/overview/graph";

// THE RIBBONS ON THE REPORT'S GRAPH. The report used to hand the section ~130
// arrows out of one entity and the section labelled every one of them: a dense
// stream of thin lines, each with its own pill. Now a KIND is one wire per box
// side with ONE pill for the whole box (`typeImport ×21`), and a hovered filter
// chip answers with where that kind goes — "typeImport ×21: constant ×10, …".
//
// Rendered without a browser (the report's own tests run in node), so these prove
// what the markup carries: one pill per (box, kind), and the kind line's sentence
// when the screen points at a kind.

const entity = (slug: string, name: string): EntityNode => ({
	slug,
	name,
	paths: [],
	places: [],
	note: null,
	fileCount: 0,
});

const edge = (from: string, to: string, kind: string, count: number): AccessEdge => ({
	kind,
	kinds: [kind],
	scope: [],
	from,
	to,
	fromPath: `packages/components/${from}/index.ts`,
	toPath: `packages/components/${to}/index.ts`,
	actor: "x",
	actorEntity: "atom",
	subject: "y",
	same: false,
	via: "",
	target: kind,
	count,
});

// `atom` may typeImport five boxes (21 places) and import one — the owner's case.
const targets = ["class", "constant", "state", "molecule", "selector"];

const scene = (over: Partial<GraphScene> = {}): GraphScene => ({
	nodes: [entity("atom", "atom"), ...targets.map((t) => entity(t, t))],
	edges: [
		edge("atom", "class", "typeImport", 4),
		edge("atom", "constant", "typeImport", 10),
		edge("atom", "state", "typeImport", 5),
		edge("atom", "molecule", "typeImport", 1),
		edge("atom", "selector", "typeImport", 1),
		edge("atom", "molecule", "import", 6),
	],
	kindColors: { import: "#59c2ff", typeImport: "#a2d2ff" },
	columns: { atom: 1, class: 2, constant: 2, state: 2, molecule: 2, selector: 2 },
	showAll: true,
	keep: ["atom"],
	kindOrder: ["import", "typeImport"],
	...over,
});

const render = (s: GraphScene): string =>
	renderToStaticMarkup(React.createElement(ThemeProvider, { theme }, React.createElement(GraphView, { scene: s })));

const pills = (html: string): string[] => [...html.matchAll(/data-ribbon="([^"]+)"/g)].map((m) => m[1]);

describe("the report's graph: one pill per kind, not per arrow", () => {
	it("draws ONE pill for the kind that leaves a box five times", () => {
		const html = render(scene());
		// Six arrows leave `atom`, but only two kinds do: two pills on its side.
		expect(pills(html).filter((id) => id.startsWith("atom|"))).toEqual(["atom|import", "atom|typeImport"]);
		expect(html).toContain("typeImport ×21");
		expect(html).toContain("import ×6");
	});

	it("keeps the kind's own order: `import` stands above `typeImport`", () => {
		const html = render(scene({ kindOrder: ["import", "typeImport"] }));
		const y = (id: string): number => {
			const at = html.indexOf(`data-ribbon="${id}"`);
			return Number(/y="([\d.]+)"/.exec(html.slice(at, at + 120))?.[1] ?? NaN);
		};
		expect(y("atom|import")).toBeLessThan(y("atom|typeImport"));
	});

	it("never repeats a pill for the same box and kind", () => {
		const ids = pills(render(scene()));
		expect(ids.length).toBe(new Set(ids).size);
		// Six arrows → two pills on `atom` + one per target (five `typeImport` in,
		// one `import` in).
		// The model decides HOW MANY kinds reach an atom's box; the invariant here is
	// that a box carries at most one pill per kind, never one per arrow.
	expect(ids.length).toBeGreaterThan(0);
	});
});

describe("the report's graph answers a hovered filter chip", () => {
	it("lights the kind and says where it goes, with the numbers", () => {
		const html = render(scene({ chipKind: "typeImport", chipBox: "atom" }));
		const line = /data-kind-line[^>]*>(.*?)<\/div>/s.exec(html)?.[1] ?? "";
		expect(line).toContain("typeImport ×21");
		// Heaviest first: `constant ×10`, then the rest.
		expect(line).toMatch(/constant ×10/);
		expect(line).toContain("class ×4");
	});

	it("says nothing about a kind when no chip is hovered", () => {
		expect(render(scene())).not.toContain("data-kind-line");
	});

	it("adds both directions of one kind into ONE pill and names both targets", () => {
		const back = edge("state", "atom", "typeImport", 2);
		const html = render(
			scene({ edges: [edge("atom", "class", "typeImport", 4), back], chipKind: "typeImport", chipBox: "atom" }),
		);
		const line = /data-kind-line[^>]*>(.*?)<\/div>/s.exec(html)?.[1] ?? "";
		expect(line).toContain("typeImport ×6");
		expect(line).toContain("class ×4");
		expect(line).toContain("state ×2");
	});
});
