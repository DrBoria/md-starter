// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { renderBoard, codeColumn } from "./helpers.js";
import { paneOf } from "@md-code/sections/default/data-display/CodeDiff/surface/scroll.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

// ── W1a: ONE SCROLL — THE BACKDROP NEVER SCROLLS ON ITS OWN ────────────────
//
// The code columns own the only vertical scroll. The ribbon layer is a fixed
// SVG overlay repainted in SCREEN coordinates on every scroll event, and its
// slots are packed INSIDE the real row band (the band never grows). There is
// no second scroll container: a phantom pane scroll range was what detached
// ribbons from their rows, so the law now forbids one by construction.

const manyRibbons = (count: number): Ribbon[] =>
	Array.from({ length: count }, (_, i) => ({
		id: `r${i}`,
		label: `label ${i}`,
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	}));

const renderTallBoard = (count: number) =>
	render(
		renderBoard({
			columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])],
			ribbons: manyRibbons(count),
			config: { boardHeight: "300px", foldUnconnected: false },
		}),
	);

describe("the backdrop has NO scroll container of its own", () => {
	it("renders no [data-sync-pane]: the only scrollers are the code columns", () => {
		const { container } = renderTallBoard(20);
		expect(container.querySelector("[data-sync-pane]")).toBeNull();
		const scrollers = [...container.querySelectorAll("[data-column]")].map((cell) => cell.firstElementChild);
		expect(scrollers.length).toBe(2);
		for (const pane of scrollers) expect(pane).toBeInstanceOf(HTMLElement);
	});

	it("the ribbon SVG is a direct overlay of the frame (not wrapped in a scroller)", () => {
		const { container } = renderTallBoard(4);
		const svg = container.querySelector("svg");
		expect(svg).not.toBeNull();
		const frame = container.firstElementChild as HTMLElement;
		expect(svg?.parentElement).toBe(frame);
	});

	it("the frame is NOT grown to any painted extent (no min-height growth)", () => {
		const { container } = renderTallBoard(20);
		const frame = container.firstElementChild as HTMLElement | null;
		expect(frame).not.toBeNull();
		expect(frame?.style.minHeight).toBe("");
	});
});

describe("column scroll wiring stays intact", () => {
	it("paneOf resolves each code column's inner scroller", () => {
		const { container } = renderTallBoard(4);
		const frame = container.firstElementChild as HTMLElement;
		for (const id of ["0", "1"]) {
			const pane = paneOf(frame, id);
			expect(pane).not.toBeNull();
			expect(pane?.parentElement?.getAttribute("data-column")).toBe(id);
		}
	});

	it("paneOf returns null for an unknown id (no reserved backdrop pane exists)", () => {
		const { container } = renderTallBoard(4);
		const frame = container.firstElementChild as HTMLElement;
		expect(paneOf(frame, "__ribbon_pane__")).toBeNull();
	});
});
