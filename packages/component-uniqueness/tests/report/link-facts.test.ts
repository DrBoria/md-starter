import { describe, expect, it } from "vitest";

import { a11yLinks, frameworkLinks, stylesLinks } from "../../report/user-report/data/links";

// ── W1f / W1g / W1h: one ribbon per scored FACT, on its own written range ────
//
// Styles: a NAME ribbon (property-name similarity) + a VALUE ribbon (value
// similarity). A11y: attribute-NAME + its VALUE. Framework: the component usage
// + one ribbon PER passed prop. All anchored on the raw source spans.

const span = (lines: readonly string[]): { startLine: number; lines: readonly string[] } => ({ startLine: 1, lines });
const textAt = (lines: readonly string[], line: number, from?: number, to?: number) =>
	from === undefined || to === undefined ? "" : lines[line - 1].slice(from, to);

describe("styles split into a name ribbon and a value ribbon", () => {
	const lines = [`<div style={{ display: "flex" }}>`];
	const other = [`<div style={{ display: "grid" }}>`];
	const model = {
		rows: [
			{
				tag: "div",
				prop: "display",
				name: "display",
				left: { name: "display: flex", value: "flex" },
				right: { name: "display: grid", value: "grid" },
				shared: true,
				same: false,
			},
		],
	};
	const links = stylesLinks(model, span(lines), span(other)) as any[];

	it("anchors the NAME on the property name at 100%, no percent printed", () => {
		const name = links.find((link) => link.connectionId === "same:styles:div:display");
		expect(name.label).toBe("style property");
		expect(textAt(lines, name.left.line, name.left.from, name.left.to)).toBe("display");
		expect(textAt(other, name.right.line, name.right.from, name.right.to)).toBe("display");
	});

	it("anchors the VALUE separately at the computed value similarity", () => {
		const value = links.find((link) => link.connectionId === "same:styles-value:div:display");
		expect(value.label).toBe("style value · 0%");
		expect(textAt(lines, value.left.line, value.left.from, value.left.to)).toBe("flex");
		expect(textAt(other, value.right.line, value.right.from, value.right.to)).toBe("grid");
	});

	it("a partial value prints its own percent (never borrowed by the name)", () => {
		const partial = {
			rows: [
				{
					tag: "div",
					prop: "border",
					name: "border",
					left: { name: "border: 1px solid red", value: "1px solid red" },
					right: { name: "border: 1px solid blue", value: "1px solid blue" },
					shared: true,
					same: false,
				},
			],
		};
		const source = [`<div style={{ border: "1px solid red" }}>`];
		const twin = [`<div style={{ border: "1px solid blue" }}>`];
		const value = (stylesLinks(partial, span(source), span(twin)) as any[]).find(
			(link) => link.connectionId === "same:styles-value:div:border",
		);
		expect(value.label).toMatch(/^style value · \d+%$/);
		expect(value.label).not.toBe("style value · 100%");
	});
});

describe("a11y splits the attribute NAME from its VALUE", () => {
	const lines = [`<button aria-label="Save" />`];
	const other = [`<button aria-label="Close" />`];
	const model = {
		rows: [
			{ name: "aria-label:save", left: { name: "aria-label:save" }, right: null, shared: false, same: false },
			{ name: "aria-label:close", left: null, right: { name: "aria-label:close" }, shared: false, same: false },
		],
	};
	const links = a11yLinks(model, span(lines), span(other)) as any[];

	it("draws an attribute-name ribbon at 100%", () => {
		const name = links.find((link) => link.connectionId === "same:a11y:aria-label");
		expect(name.label).toBe("a11y attribute");
		expect(textAt(lines, name.left.line, name.left.from, name.left.to)).toBe("aria-label");
		expect(textAt(other, name.right.line, name.right.from, name.right.to)).toBe("aria-label");
	});

	it("draws a separate value ribbon with the computed value degree", () => {
		const value = links.find((link) => link.connectionId === "same:a11y-value:aria-label");
		expect(value.label).toBe("a11y value · 0%");
		expect(textAt(lines, value.left.line, value.left.from, value.left.to)).toBe("Save");
		expect(textAt(other, value.right.line, value.right.from, value.right.to)).toBe("Close");
	});
});

describe("framework splits the usage from each passed prop", () => {
	const lines = [`<Button onClick={go} variant="primary" />`];
	const other = [`<Button onClick={go} size="lg" />`];
	const model = {
		rows: [
			{
				name: "Button",
				left: { name: "Button", line: 1 },
				right: { name: "Button", line: 1 },
				shared: true,
				same: true,
				leftProps: ["onClick", "variant"],
				rightProps: ["onClick", "size"],
				sharedProps: ["onClick"],
			},
		],
	};
	const links = frameworkLinks(model, span(lines), span(other)) as any[];

	it("draws the component usage ribbon", () => {
		const usage = links.find((link) => link.connectionId === "same:framework:Button:1:1");
		expect(usage).toBeTruthy();
		expect(usage.label).toBe("component usage");
	});

	it("draws one ribbon per scored prop, anchored on the JSX attribute", () => {
		const shared = links.find((link) => link.connectionId === "same:framework-prop:Button:onClick:1:1");
		expect(shared).toBeTruthy();
		expect(shared.label).toBe("passed prop");
		expect(textAt(lines, shared.left.line, shared.left.from, shared.left.to)).toBe("onClick");
		expect(textAt(other, shared.right.line, shared.right.from, shared.right.to)).toBe("onClick");

		const onlyLeft = links.find((link) => link.connectionId === "same:framework-prop:Button:variant:1:1");
		expect(onlyLeft.right).toBeNull();
		expect(textAt(lines, onlyLeft.left.line, onlyLeft.left.from, onlyLeft.left.to)).toBe("variant");

		const onlyRight = links.find((link) => link.connectionId === "same:framework-prop:Button:size:1:1");
		expect(onlyRight.left).toBeNull();
		expect(textAt(other, onlyRight.right.line, onlyRight.right.from, onlyRight.right.to)).toBe("size");
	});
});
