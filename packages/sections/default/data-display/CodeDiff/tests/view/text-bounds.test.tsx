// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { renderBoard, codeColumn } from "./helpers.js";

// REGRESSION: row TEXT lives INSIDE its column cell. The corridor between
// columns carries only ribbon geometry (an SVG underlay) — never a code glyph.
// When the board is bounded the cell clips at its own edge (overflow: hidden);
// without it the column's scroller (overflow-x: auto) clips. Either way no row
// text may render under the corridor.

const longLine = "const value = someFunction(argumentOne, argumentTwo, argumentThree);";

describe("row text is bounded by its column cell", () => {
	it("keeps every row anchor inside a [data-column] cell (none in a corridor)", () => {
		render(
			renderBoard({ columns: [codeColumn("left", [longLine]), codeColumn("right", [longLine])], corridors: [80, 80] }),
		);
		const anchors = [...document.querySelectorAll("[data-anchor]")];
		expect(anchors.length).toBeGreaterThan(0);
		for (const anchor of anchors) {
			expect(anchor.closest("[data-column]")).not.toBeNull();
			expect(anchor.closest("[data-corridor]")).toBeNull();
		}
	});

	it("clips the column cell when the board is bounded", () => {
		render(
			renderBoard({
				columns: [codeColumn("left", [longLine]), codeColumn("right", [longLine])],
				corridors: [80, 80],
				config: { boardHeight: "300px" },
			}),
		);
		const cell = document.querySelector("[data-column]");
		expect(cell).not.toBeNull();
		expect(getComputedStyle(cell as Element).overflow).toBe("hidden");
	});
});
