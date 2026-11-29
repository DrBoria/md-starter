// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { codeBoard } from "@md-code/styles/themes";
import { ConnectionsGraph } from "@md-code/sections/default/data-display/ConnectionsGraph/index";
import type {
	GraphNode,
	GraphEdge,
	EdgeKind,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// A synthetic PROJECT-DEPENDENCY graph — non-FA data — proving the section is
// generic. The kinds map onto status tones the `codeBoard` zone declares.
const nodes: GraphNode[] = [
	{ id: "app", label: "app", count: 3 },
	{ id: "lib", label: "lib" },
	{ id: "utils", label: "utils" },
];
const edges: GraphEdge[] = [
	{ from: "app", to: "lib", kind: "imports" },
	{ from: "lib", to: "utils", kind: "calls" },
];
const edgeKinds: EdgeKind[] = [
	{ key: "imports", tone: "changed" },
	{ key: "calls", tone: "added" },
];

const renderGraph = (over: Record<string, unknown> = {}): ReturnType<typeof render> =>
	render(
		<ThemeProvider theme={codeBoard}>
			<ConnectionsGraph nodes={nodes} edges={edges} edgeKinds={edgeKinds} {...over} />
		</ThemeProvider>,
	);

describe("ConnectionsGraph — rendering", () => {
	it("draws a box per node and every wire in the calm hairline at rest", () => {
		renderGraph();
		expect(document.querySelectorAll("[data-node]").length).toBe(3);
		expect(document.querySelectorAll("[data-edge]").length).toBe(2);
		const path = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(path.getAttribute("stroke-width")).toBe("1");
		expect(path.getAttribute("stroke-opacity")).toBe("0.35");
	});

	it("draws an arrow per edge on the `all` chip", () => {
		renderGraph({ focusKind: "all" });
		expect(document.querySelectorAll("[data-edge]").length).toBe(2);
	});

	it("shows the zoom toolbar (in / out / fit)", () => {
		renderGraph();
		expect(screen.getByTitle("Zoom in")).toBeTruthy();
		expect(screen.getByTitle("Zoom out")).toBeTruthy();
		expect(screen.getByTitle("Fit the whole graph")).toBeTruthy();
	});

	it("shows the status line counts and the hover hint when nothing is hovered", () => {
		renderGraph();
		const status = document.querySelector("[data-status]");
		expect(status?.textContent).toContain("3 nodes");
		expect(status?.textContent).toContain("2 edges");
		expect(status?.textContent).toContain("click a box for its boundary");
	});

	it("colours an arrow from its kind's status tone", () => {
		renderGraph({ focusKind: "all" });
		const path = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(path.getAttribute("stroke")).toBe(codeBoard.colors.status?.changed?.content);
	});
});

describe("ConnectionsGraph — the count rows of the selected box", () => {
	it("puts ONE row per kind INSIDE the box, and nothing on the canvas", () => {
		renderGraph({ keep: ["app"] });
		// `app` sends `imports` to `lib`: ONE row, inside the box, no pill beside it.
		expect(document.querySelectorAll("[data-ribbon]").length).toBe(1);
		const row = document.querySelector('[data-ribbon="app|imports"]');
		expect(row?.textContent).toContain("imports ×1");
		// The row lives inside the box's own rectangle, not beside it.
		expect(row?.closest("[data-node]")).toBeTruthy();
	});

	it("lights the whole kind of a hovered row and leaves other kinds calm", () => {
		renderGraph({ keep: ["app"] });
		fireEvent.mouseEnter(document.querySelector('[data-ribbon="app|imports"]') as Element);
		const mine = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(mine.getAttribute("stroke-width")).toBe("2");
		expect(mine.getAttribute("stroke-opacity")).toBe("1");
	});

	it("drops the ↻ self-relation badges from a box that already names its kinds", () => {
		const loopEdges: GraphEdge[] = [...edges, { from: "app", to: "app", kind: "imports" }, { from: "lib", to: "lib", kind: "calls" }];
		render(
			<ThemeProvider theme={codeBoard}>
				<ConnectionsGraph nodes={nodes} edges={loopEdges} edgeKinds={edgeKinds} keep={["app"]} />
			</ThemeProvider>,
		);
		const badge = (id: string): boolean =>
			[...(document.querySelector(`[data-node="${id}"]`) as Element).querySelectorAll("text")].some(
				(t) => t.textContent?.startsWith("↻") === true,
			);
		// The centre lists its kinds as rows — a badge per kind would only repeat them.
		expect(badge("app")).toBe(false);
		// A box without rows keeps its self-relation badges.
		expect(badge("lib")).toBe(true);
	});

	it("names the boxes the hovered row reaches, with their numbers", () => {
		renderGraph({ keep: ["app"] });
		fireEvent.mouseEnter(document.querySelector('[data-ribbon="app|imports"]') as Element);
		const line = document.querySelector("[data-ribbon-line]");
		expect(line?.textContent).toContain("imports ×1");
		expect(line?.textContent).toContain("lib ×1");
	});

	it("lights every ribbon of the kind the consumer points at (its own chip)", () => {
		renderGraph({ focusKind: "calls" });
		const calls = document.querySelector('[data-edge="lib->utils"] path') as SVGPathElement;
		expect(calls.getAttribute("stroke-width")).toBe("2");
		expect(calls.getAttribute("stroke-opacity")).toBe("1");
		// Only the pointed-at kind is lit: every other wire stays calm behind it.
		const other = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(other.getAttribute("stroke-width")).toBe("1");
		expect(other.getAttribute("stroke-opacity")).toBe("0.35");
	});
});

describe("ConnectionsGraph — the calm canvas", () => {
	const refused: GraphEdge[] = [
		{ from: "app", to: "lib", kind: "imports" },
		{ from: "app", to: "utils", kind: "calls", broken: true },
	];

	it("draws every wire calm by default, and the `all` chip is that same calm", () => {
		renderGraph();
		expect(document.querySelectorAll("[data-edge]").length).toBe(2);
		renderGraph({ focusKind: "all" });
		const path = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(path.getAttribute("stroke-width")).toBe("1");
		expect(path.getAttribute("stroke-opacity")).toBe("0.35");
	});

	it("never draws a refused pair as a wire: its count lives on the pill", () => {
		renderGraph({ edges: refused });
		expect(document.querySelector('[data-edge="app->utils"]')).toBeNull();
		renderGraph({ edges: refused, focusKind: "all" });
		expect(document.querySelector('[data-edge="app->utils"]')).toBeNull();
		renderGraph({ edges: refused, focusKind: "calls" });
		expect(document.querySelector('[data-edge="app->utils"]')).toBeNull();
	});
});

describe("ConnectionsGraph — focus & interaction", () => {
	it("highlights the focused node", () => {
		renderGraph({ focus: "lib" });
		const rect = document.querySelector('[data-node="lib"] rect') as SVGRectElement;
		expect(rect.getAttribute("stroke")).toBe(codeBoard.colors.highlighted);
	});

	it("calls onFocus with the clicked node id", () => {
		const onFocus = vi.fn();
		renderGraph({ onFocus });
		fireEvent.click(document.querySelector('[data-node="app"]') as Element);
		expect(onFocus).toHaveBeenCalledWith("app");
	});

	it("does not throw when a zoom button is pressed", () => {
		renderGraph();
		expect(() => fireEvent.click(screen.getByTitle("Zoom in"))).not.toThrow();
	});
});

describe("ConnectionsGraph — the tree of one central box", () => {
	// The reader selected `app`: its relations are ONE trunk per kind with a
	// branch per target, and only the centre wears the pills.
	const tree = { keep: ["app"] };

	it("draws the centre's trunk and branch calm at rest, and the targets stay bare", () => {
		renderGraph(tree);
		expect(document.querySelectorAll("[data-trunk]").length).toBe(1);
		expect(document.querySelectorAll("[data-edge]").length).toBe(1);
		const trunk = document.querySelector('[data-trunk="app|right|imports"] path') as SVGPathElement;
		expect(trunk.getAttribute("stroke-width")).toBe("1");
		expect(trunk.getAttribute("stroke-opacity")).toBe("0.35");
		// ONE row: the centre's `imports`, inside the box. `lib`'s own `calls` count
		// is gone with its branch (that pair does not touch the centre).
		expect(document.querySelectorAll("[data-ribbon]").length).toBe(1);
		expect(document.querySelector('[data-ribbon="app|imports"]')).toBeTruthy();
	});

	it("starts the trunk AT the box's edge with a stub, and never puts a head on top of it", () => {
		renderGraph(tree);
		const [stub, run] = [...document.querySelectorAll('[data-trunk="app|right|imports"] path')];
		// The stub leaves the box's own edge at the port and runs to the trunk's x.
		expect(stub.getAttribute("d")).toMatch(/^M[\d.]+,([\d.]+) H[\d.]+$/);
		expect(stub.getAttribute("marker-start")).toBeNull();
		// The vertical run has no arrowhead: a wire never points into the void.
		expect(run.getAttribute("d")).toMatch(/^M[\d.]+,[\d.]+ V[\d.]+/);
		expect(run.getAttribute("marker-start")).toBeNull();
	});

	it("lights the WHOLE kind from a hovered trunk, both sides, the rest stays calm", () => {
		renderGraph({ keep: ["app"] });
		fireEvent.mouseEnter(document.querySelector('[data-trunk="app|right|imports"]') as Element);
		expect(document.querySelector('[data-edge="app->lib"]')?.getAttribute("class")).toBe("active");
		const mine = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(mine.getAttribute("stroke-width")).toBe("2");
		expect(mine.getAttribute("stroke-opacity")).toBe("1");
	});

	it("draws ONE trunk per (side, kind) and one horizontal branch per target", () => {
		renderGraph({ ...tree, focusKind: "all" });
		expect(document.querySelectorAll("[data-trunk]").length).toBe(1);
		expect(document.querySelector('[data-trunk="app|right|imports"]')).toBeTruthy();
		expect(document.querySelectorAll("[data-edge]").length).toBe(1);
		const d = document.querySelector('[data-edge="app->lib"] path')?.getAttribute("d") ?? "";
		// `M x,y H tx` — one horizontal run at the target's own port height.
		expect(d).toMatch(/^M[\d.]+,([\d.]+) H[\d.]+$/);
	});

	it("leaves the centre's tree calm while another kind is pointed at", () => {
		renderGraph({ ...tree, focusKind: "calls" });
		const trunk = document.querySelector('[data-trunk="app|right|imports"] path') as SVGPathElement;
		expect(trunk.getAttribute("stroke-width")).toBe("1");
		expect(trunk.getAttribute("stroke-opacity")).toBe("0.35");
		expect(document.querySelectorAll("[data-edge]").length).toBe(1);
	});

	it("lights a kind from its centre pill: that trunk and its branches only", () => {
		renderGraph(tree);
		fireEvent.mouseEnter(document.querySelector('[data-ribbon="app|imports"]') as Element);
		expect(document.querySelector('[data-trunk="app|right|imports"]')).toBeTruthy();
		expect(document.querySelector('[data-edge="app->lib"]')).toBeTruthy();
		const path = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(path.getAttribute("stroke-width")).toBe("2");
	});
});
