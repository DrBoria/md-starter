// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { codeBoard } from "@md/styles/themes";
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
	it("draws a box per node and an arrow per edge", () => {
		renderGraph();
		expect(document.querySelectorAll("[data-node]").length).toBe(3);
		expect(document.querySelectorAll("[data-edge]").length).toBe(2);
	});

	it("shows the zoom toolbar (in / out / fit)", () => {
		renderGraph();
		expect(screen.getByTitle("Zoom in")).toBeTruthy();
		expect(screen.getByTitle("Zoom out")).toBeTruthy();
		expect(screen.getByTitle("Fit the whole graph")).toBeTruthy();
	});

	it("shows the status line counts when nothing is hovered", () => {
		renderGraph();
		const status = document.querySelector("[data-status]");
		expect(status?.textContent).toContain("3 nodes");
		expect(status?.textContent).toContain("2 edges");
	});

	it("colours an arrow from its kind's status tone", () => {
		renderGraph();
		const path = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(path.getAttribute("stroke")).toBe(codeBoard.colors.status?.changed?.content);
	});
});

describe("ConnectionsGraph — ribbons", () => {
	it("draws ONE pill per box and kind, not one per arrow", () => {
		renderGraph();
		// `app` sends `imports` to `lib`, `lib` sends `calls` to `utils`: two arrows,
		// but FOUR pills — one per box and kind — and never one per arrow.
		expect(document.querySelectorAll("[data-ribbon]").length).toBe(4);
		expect(document.querySelector('[data-ribbon="app|imports"]')).toBeTruthy();
		expect(document.querySelector('[data-ribbon="lib|calls"]')).toBeTruthy();
	});

	it("lights the whole ribbon of a hovered pill and lets the others step back", () => {
		renderGraph();
		fireEvent.mouseEnter(document.querySelector('[data-ribbon="app|imports"]') as Element);
		const mine = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		const other = document.querySelector('[data-edge="lib->utils"] path') as SVGPathElement;
		expect(mine.getAttribute("stroke-width")).toBe("2");
		expect(mine.getAttribute("stroke-opacity")).toBe("1");
		expect(other.getAttribute("stroke-opacity")).toBe("0.1");
	});

	it("names the boxes the hovered ribbon reaches, with their numbers", () => {
		renderGraph();
		fireEvent.mouseEnter(document.querySelector('[data-ribbon="app|imports"]') as Element);
		const line = document.querySelector("[data-ribbon-line]");
		expect(line?.textContent).toContain("imports ×1");
		expect(line?.textContent).toContain("lib ×1");
	});

	it("lights every ribbon of the kind the consumer points at (its own chip)", () => {
		renderGraph({ focusKind: "calls" });
		const calls = document.querySelector('[data-edge="lib->utils"] path') as SVGPathElement;
		const imports = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(calls.getAttribute("stroke-width")).toBe("2");
		expect(imports.getAttribute("stroke-opacity")).toBe("0.1");
	});
});

describe("ConnectionsGraph — the calm canvas", () => {
	const refused: GraphEdge[] = [
		{ from: "app", to: "lib", kind: "imports" },
		{ from: "app", to: "utils", kind: "calls", broken: true },
	];

	it("keeps the default canvas a hairline at a third opacity", () => {
		renderGraph();
		const path = document.querySelector('[data-edge="app->lib"] path') as SVGPathElement;
		expect(path.getAttribute("stroke-width")).toBe("1");
		expect(path.getAttribute("stroke-opacity")).toBe("0.35");
	});

	it("hides a refused arrow until its own kind is pointed at", () => {
		renderGraph({ edges: refused });
		expect(document.querySelector('[data-edge="app->utils"]')).toBeNull();
		renderGraph({ edges: refused, focusKind: "calls" });
		expect(document.querySelectorAll('[data-edge="app->utils"]').length).toBe(1);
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
