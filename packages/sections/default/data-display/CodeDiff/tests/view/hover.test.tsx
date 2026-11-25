// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { renderBoard, codeColumn } from "./helpers.js";
import type { Column, Ribbon } from "@md-code/sections/default/data-display/CodeDiff/model/index.js";

// HOVER = ONE CHAIN. A batch of independent rows (methods) must not light the
// whole column; a nested group's HEADER lights its members (parent hint), a
// MEMBER lights only its own chain.

const ribbons: Ribbon[] = [
	{ id: "m1", tone: "duplicate", ends: [{ column: "0", rows: ["1"] }, { column: "1", rows: ["1"] }] },
	{ id: "m2", tone: "duplicate", ends: [{ column: "0", rows: ["2"] }, { column: "1", rows: ["2"] }] },
	{ id: "m3", tone: "duplicate", ends: [{ column: "0", rows: ["3"] }, { column: "1", rows: ["3"] }] },
];

const hotIds = (): string[] => [...document.querySelectorAll('[data-ribbon][data-hot="true"]')].map((g) => g.getAttribute("data-ribbon") ?? "");

describe("hover lights ONE chain, not the column", () => {
	it("hovering a row of an independent batch lights only its own ribbon", () => {
		render(renderBoard({ columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])], ribbons, config: { foldUnconnected: false } }));
		fireEvent.pointerOver(document.querySelector('[data-column="0"] [data-item="2"]') as Element);
		expect(hotIds()).toEqual(["m2"]);
	});

	it("hovering a ribbon lights only that ribbon", () => {
		render(renderBoard({ columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])], ribbons, config: { foldUnconnected: false } }));
		fireEvent.pointerOver(document.querySelector('[data-ribbon="m3"]') as Element);
		expect(hotIds()).toEqual(["m3"]);
	});

	it("no separate band elements exist — the ribbon itself is the highlight", () => {
		render(renderBoard({ columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])], ribbons, config: { foldUnconnected: false } }));
		expect(document.querySelectorAll("[data-band]").length).toBe(0);
		expect(document.querySelectorAll("[data-group-hint]").length).toBe(0);
	});
});

describe("group hover: header lights members, member does not", () => {
	const grouped = (id: string): Column => ({
		id,
		rows: [
			{ id: "h", text: "header", group: "g", groupHeader: true },
			{ id: "p1", text: "member one", group: "g", indent: 1 },
			{ id: "p2", text: "member two", group: "g", indent: 1 },
		],
	});

	it("hovering the HEADER paints a group hint on the members", () => {
		render(renderBoard({ columns: [grouped("0"), grouped("1")], config: { foldUnconnected: false } }));
		fireEvent.pointerOver(document.querySelector('[data-column="0"] [data-item="h"]') as Element);
		const hints = [...document.querySelectorAll("[data-group-hint]")].map((p) => p.getAttribute("data-group-hint"));
		expect(hints).toContain("0::p1");
		expect(hints).toContain("0::p2");
		expect(hints).toContain("1::p1");
	});

	it("hovering a MEMBER does NOT light the whole group", () => {
		render(renderBoard({ columns: [grouped("0"), grouped("1")], config: { foldUnconnected: false } }));
		fireEvent.pointerOver(document.querySelector('[data-column="0"] [data-item="p1"]') as Element);
		expect(document.querySelectorAll("[data-group-hint]").length).toBe(0);
	});
});

describe("one block of several units: a row hover never burns the block", () => {
	// THE REPORTED BUG: hovering row 32 of a block spanning rows 32…52 burned
	// every row of the block. THE LAW: a row/word hover lights ONE unit; only a
	// hover on the block's BODY or CAPTION lights every member.
	const block: Ribbon[] = [
		{ id: "b1", tone: "duplicate", label: "hunk", ends: [{ column: "0", rows: ["1"] }, { column: "1", rows: ["1"] }] },
		{ id: "b2", tone: "duplicate", label: "hunk", ends: [{ column: "0", rows: ["2"] }, { column: "1", rows: ["2"] }] },
		{ id: "b3", tone: "duplicate", label: "hunk", ends: [{ column: "0", rows: ["3"] }, { column: "1", rows: ["3"] }] },
	];
	const board = (): void => {
		render(renderBoard({ columns: [codeColumn("0", ["a", "b", "c"]), codeColumn("1", ["a", "b", "c"])], ribbons: block, config: { foldUnconnected: false } }));
	};

	it("folds the three units into ONE block body", () => {
		board();
		expect(document.querySelectorAll("[data-block-plateau]").length).toBe(1);
	});

	it("lights only the hovered row's unit", () => {
		board();
		fireEvent.pointerOver(document.querySelector('[data-column="0"] [data-item="2"]') as Element);
		expect(hotIds()).toEqual(["b2"]);
		expect(document.querySelectorAll("[data-unit-hot]").length).toBe(1);
	});

	it("lights every member only when the BODY is under the pointer", () => {
		board();
		fireEvent.pointerOver(document.querySelector("[data-block-plateau]") as Element);
		expect(hotIds().sort()).toEqual(["b1", "b2", "b3"]);
		expect(document.querySelectorAll("[data-unit-hot]").length).toBe(0);
	});
});
