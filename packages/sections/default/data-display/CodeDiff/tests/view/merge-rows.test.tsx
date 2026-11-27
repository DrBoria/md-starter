// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { renderBoard, codeColumn } from "./helpers.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

// THE MERGE LAW, through the real board: adjacent identical-text rows render as
// ONE row (with a truthful gutter range); 99%-similar rows stay two; ribbon ends
// that pointed at any merged member still draw, and hover narrowing stays
// per-chain through the merged display.

const items = (): Element[] => [...document.querySelectorAll('[data-column="0"] [data-item]')];
const hotIds = (): string[] =>
	[...document.querySelectorAll('[data-ribbon][data-hot="true"]')].map((g) => g.getAttribute("data-ribbon") ?? "");

describe("(a) adjacent identical-text rows render as ONE row", () => {
	it("collapses two identical adjacent rows into one displayed row with a range plate", () => {
		render(renderBoard({ columns: [codeColumn("0", ["dup", "dup", "other"])], config: { foldUnconnected: false } }));
		expect(items().length).toBe(2);
		expect(document.querySelectorAll('[data-column="0"]').length).toBe(1);
		expect(document.querySelector('[data-column="0"] [data-plate]')?.textContent).toBe("1–2");
	});
});

describe("(b) 99%-similar rows stay two", () => {
	it("renders two rows when the texts differ by one character", () => {
		render(renderBoard({ columns: [codeColumn("0", ["dup x", "dup y"])], config: { foldUnconnected: false } }));
		expect(items().length).toBe(2);
	});
});

describe("(a) ribbon ends naming any merged member still draw", () => {
	it("draws one ribbon for an end that named both merged members", () => {
		const ribbon: Ribbon = {
			id: "r",
			tone: "duplicate",
			ends: [
				{ column: "0", rows: ["1", "2"] },
				{ column: "1", rows: ["1", "2"] },
			],
		};
		render(
			renderBoard({
				columns: [codeColumn("0", ["dup", "dup", "other"]), codeColumn("1", ["dup", "dup", "other"])],
				ribbons: [ribbon],
				config: { foldUnconnected: false },
			}),
		);
		const group = document.querySelector('[data-ribbon="r"]') as SVGGElement | null;
		expect(group).toBeTruthy();
		expect(group?.querySelectorAll("path").length).toBe(1);
	});
});

describe("(d) hover narrowing stays per-chain through the merged display", () => {
	it("hovering a merged row lights only the chain that names it", () => {
		const r1: Ribbon = {
			id: "r1",
			tone: "duplicate",
			ends: [
				{ column: "0", rows: ["1"] },
				{ column: "1", rows: ["1"] },
			],
		};
		const r2: Ribbon = {
			id: "r2",
			tone: "duplicate",
			ends: [
				{ column: "0", rows: ["3"] },
				{ column: "1", rows: ["3"] },
			],
		};
		render(
			renderBoard({
				columns: [codeColumn("0", ["dup", "dup", "changed"]), codeColumn("1", ["dup", "dup", "changed"])],
				ribbons: [r1, r2],
				config: { foldUnconnected: false },
			}),
		);
		fireEvent.pointerOver(document.querySelector('[data-column="0"] [data-item="1"]') as Element);
		expect(hotIds()).toEqual(["r1"]);
	});
});
