// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { charAt } from "@md-code/sections/default/data-display/CodeDiff/rows/caret.js";

// REGRESSION: the row's line-number plate ("14") is a sibling of the code text
// inside the row. It must NOT contribute to the caret offset — otherwise every
// word-hover offset is shifted by the plate's width (parser columns drift).

const TEXT = "\treturn { id }";
const AT = TEXT.indexOf("id"); // the offset the parser reports for `id`

/** A row line: a plate span "14" then the code text span. */
const line = (): { el: HTMLDivElement; text: Text; plate: Text } => {
	const el = document.createElement("div");
	el.setAttribute("data-anchor", "1");
	const plate = document.createElement("span");
	plate.setAttribute("data-plate", "");
	const plateText = document.createTextNode("14");
	plate.append(plateText);
	const span = document.createElement("span");
	const text = document.createTextNode(TEXT);
	span.append(text);
	el.append(plate, span);
	return { el, text, plate: plateText };
};

type CaretPosition = { readonly offsetNode: Node | null; readonly offset: number };

const stubCaret = (node: Node, offset: number): void => {
	Object.defineProperty(document, "caretPositionFromPoint", {
		configurable: true,
		value: (): CaretPosition => ({ offsetNode: node, offset }),
	});
};

afterEach(() => {
	Reflect.deleteProperty(document, "caretPositionFromPoint");
});

describe("charAt counts only the row TEXT, never the plate", () => {
	it("returns the offset within the text (plate digits excluded)", () => {
		const { el, text } = line();
		stubCaret(text, AT);
		expect(charAt(el, 0, 0)).toBe(AT);
		// The old walk counted the plate "14" first → AT + 2.
		expect(charAt(el, 0, 0)).not.toBe(AT + 2);
	});

	it("counts to the caret inside a later word without the plate", () => {
		const { el, text } = line();
		stubCaret(text, AT + 2); // just past `id`, before the space
		expect(charAt(el, 0, 0)).toBe(AT + 2);
	});

	it("ignores a caret that lands on the plate itself", () => {
		const { el, plate } = line();
		stubCaret(plate, 1);
		expect(charAt(el, 0, 0)).toBeUndefined();
	});
});
