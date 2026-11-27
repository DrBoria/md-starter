import { describe, expect, it } from "vitest";
import { rowViewOf } from "@md-code/sections/default/data-display/CodeDiff/columns/paint.js";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type {
	Row,
	RowTextSpan,
	TextRangeHighlight,
} from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import { codeBoard } from "@md/styles/themes";

// A glued lane holds several standing word marks (sign / abs / rounded) on the
// SAME row. Hovering ONE word must outline ONLY that word's range (+ its twin),
// never every sibling mark on the row (criterion 6b). A whole-lane (row/road)
// chain carries every anchor, so it still outlines the lane (criterion 6a).

const TEXT = "sign abs rounded";
const SIGN: TextRangeHighlight = { from: 0, to: 4 };
const ABS: TextRangeHighlight = { from: 5, to: 8 };
const ROUNDED: TextRangeHighlight = { from: 9, to: 16 };

const row: Row = { id: "1", text: TEXT, marks: [SIGN, ABS, ROUNDED] };
const column: Column = { id: "0", rows: [row] };

const view = (focus: readonly TextRangeHighlight[]): readonly RowTextSpan[] =>
	rowViewOf({ row, column, focus, theme: codeBoard, tones: {}, tokenize: undefined }).spans;

const strongText = (spans: readonly RowTextSpan[]): string =>
	spans
		.filter((s) => s.strong === true)
		.map((s) => s.text)
		.join("");
const paintedText = (spans: readonly RowTextSpan[]): string =>
	spans
		.filter((s) => s.paint === true)
		.map((s) => s.text)
		.join("");

describe("rowViewOf mark selection", () => {
	it("a word chain outlines ONLY that word, not the row's sibling standing marks", () => {
		const spans = view([{ ...ROUNDED, strong: true }]);
		expect(strongText(spans)).toBe("rounded");
	});

	it("a word chain paints the word but never its sibling marks", () => {
		const spans = view([{ ...ROUNDED, strong: true }]);
		expect(paintedText(spans)).toBe("rounded");
	});

	it("no chain: standing marks paint as wash, never strong", () => {
		const spans = view([]);
		expect(strongText(spans)).toBe("");
		expect(paintedText(spans)).toBe("signabsrounded");
	});

	it("a whole-lane chain outlines every anchor", () => {
		const spans = view([
			{ ...SIGN, strong: true },
			{ ...ABS, strong: true },
			{ ...ROUNDED, strong: true },
		]);
		expect(strongText(spans)).toBe("signabsrounded");
	});
});
