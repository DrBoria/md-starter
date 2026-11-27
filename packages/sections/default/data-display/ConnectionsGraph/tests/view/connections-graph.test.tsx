// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { codeBoard } from "@md/styles/themes";
import { ConnectionsGraph } from "@md-code/sections/default/data-display/ConnectionsGraph/index.js";
import type {
	GraphNode,
	GraphEdge,
	EdgeKind,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";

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
