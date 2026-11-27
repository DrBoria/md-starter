// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { renderBoard, codeColumn } from "./helpers.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

// THE RIBBON IS ONE ENTITY, committed to the DOM: each ribbon is ONE path
// covering its rows and the corridor; no separate band elements exist; hover
// paints the whole ribbon in one hot shade; word marks are the only other
// highlight on the code.

const ribbons: Ribbon[] = [
	{
		id: "m1",
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["1"] },
			{ column: "1", rows: ["1"] },
		],
	},
	{
		id: "m2",
		tone: "duplicate",
		ends: [
			{ column: "0", rows: ["2"] },
			{ column: "1", rows: ["2"] },
		],
	},
];

const board = () =>
	render(
		renderBoard({
			columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])],
			ribbons,
			config: { foldUnconnected: false },
		}),
	);

describe("one-entity ribbon DOM", () => {
	it("each ribbon is exactly ONE path; no data-band elements exist", () => {
		board();
		for (const g of [...document.querySelectorAll("[data-ribbon]")]) {
			expect(g.querySelectorAll("path").length).toBe(1);
		}
		expect(document.querySelectorAll("[data-band]").length).toBe(0);
	});

	it("no row carries a background wash of its own", () => {
		board();
		for (const host of [...document.querySelectorAll("[data-row-host]")]) {
			const row = host.firstElementChild;
			const bg = row instanceof HTMLElement ? getComputedStyle(row).backgroundColor : "";
			expect(bg === "" || bg === "transparent" || bg === "rgba(0, 0, 0, 0)").toBe(true);
		}
	});

	it("hover paints the hovered ribbon's block in the hot alpha; the other block stays standing", () => {
		board();
		fireEvent.pointerOver(document.querySelector('[data-ribbon="m2"]') as Element);
		// THE LAW: the alpha lives on the COLOUR group, once. A hovered block takes
		// the hot fill's alpha (hence its own group); a standing block keeps the
		// standing one — same colour, different alpha, therefore different group.
		const paintOf = (id: string): Element | null | undefined =>
			document.querySelector(`[data-block="${id}"]`)?.closest("[data-paint]");
		expect(Number(paintOf("m2")?.getAttribute("opacity"))).toBeCloseTo(0.34, 9);
		expect(Number(paintOf("m1")?.getAttribute("opacity"))).toBeCloseTo(0.16, 9);
		// The paths themselves carry no alpha: the colour is bare, the group decides.
		expect(document.querySelector('[data-ribbon="m2"] path')?.getAttribute("fill")).toBe("rgb(255, 107, 107)");
		expect(document.querySelector('[data-ribbon="m1"] path')?.getAttribute("fill")).toBe("rgb(255, 107, 107)");
		expect(document.querySelectorAll("[data-band]").length).toBe(0);
	});

	it("a one-sided member is ONE path (row + tongue), no second element", () => {
		const oneSided: Ribbon[] = [{ id: "solo", tone: "unique", ends: [{ column: "0", rows: ["1"] }] }];
		render(
			renderBoard({
				columns: [codeColumn("0", ["a", "b"]), codeColumn("1", ["a", "b"])],
				ribbons: oneSided,
				config: { foldUnconnected: false },
			}),
		);
		const g = document.querySelector('[data-ribbon="solo"]') as SVGGElement;
		expect(g).toBeTruthy();
		expect(g.querySelectorAll("path").length).toBe(1);
		expect(document.querySelectorAll("[data-band]").length).toBe(0);
	});
});
