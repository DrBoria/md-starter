import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { colonOfKey, findKeyColon, factLinks } from "../fact-links.ts";
import type { FactSpec, SourceSpan } from "../fact-links.ts";

// ── THE GENERIC FACT SPLITTER ──────────────────────────────────────────────
//
// One link per FACT, each anchored on the exact written range: the NAME is the
// identifier, the TYPE is the text after the key's colon. The degree comes from
// the fact the caller scored — the splitter only places it.
//
// Run with Node's own test runner (no build step, like the rest of this
// package): `node --test tests/*.test.ts`.

const span = (lines: readonly string[], startLine = 1): SourceSpan => ({ startLine, lines });

const propertyFacts = (shared: boolean, sameType: boolean): FactSpec[] => [
	{ fact: "property-name", anchor: "name", label: "property", degree: 1, shared },
	...(shared ? [{ fact: "property-type", anchor: "type", label: "property type", degree: sameType ? 1 : 0.5, shared: true }] : []),
];

describe("colonOfKey / findKeyColon", () => {
	it("finds the position just after a bare key's colon", () => {
		const line = "\tlineIndex: Map<number, Range[]>;";
		assert.equal(colonOfKey("lineIndex", line), line.indexOf(":") + 1);
	});

	it("finds a quoted key followed by its colon", () => {
		const line = '  "7": 7,';
		assert.equal(colonOfKey("7", line), line.indexOf(":") + 1);
	});

	it("does not match a bare key that is a fragment of a longer word", () => {
		assert.equal(colonOfKey("index", "\tlineIndex: string;"), null);
	});

	it("walks the span-relative lines from a cursor", () => {
		const lines = ["{", '\t"a": 1,', '\t"b": 2,'];
		assert.deepEqual(findKeyColon("b", lines, { line: 1, col: 0 }), { line: 2, col: lines[2].indexOf(":") + 1 });
	});
});

describe("factLinks: name and type are separate ribbons on exact ranges", () => {
	it('anchors the name identifier and the value after the colon on `"7": 7,`', () => {
		const lines = ["{", '  "7": 7,', "}"];
		const links = factLinks(
			{ name: "7", left: { name: "7", type: "7", line: 2 }, right: { name: "7", type: "7", line: 2 } },
			propertyFacts(true, true),
			{ left: span(lines), right: span(lines) },
		);
		assert.equal(links.length, 2);

		const [name, type] = links;
		// The quoted key anchors INSIDE the quotes.
		assert.equal(name.left?.line, 2);
		assert.equal(name.left?.from, 3);
		assert.equal(name.left?.to, 4);
		assert.equal(name.right?.from, 3);
		assert.equal(name.label, "property");
		// The value after the colon, not the key.
		const value = lines[1].indexOf("7", lines[1].indexOf(":") + 1);
		assert.equal(type.left?.from, value);
		assert.equal(type.left?.to, value + 1);
		assert.equal(type.label, "property type");
	});

	it("anchors the identifier and the written type on `lineIndex: Map<number, Range[]>;`", () => {
		const lines = ["type DocumentData = {", "\tlineIndex: Map<number, Range[]>;", "};"];
		const links = factLinks(
			{ name: "lineIndex", left: { name: "lineIndex", type: "Map<number, Range[]>", line: 2 }, right: { name: "lineIndex", type: "Map<number, Range[]>", line: 2 } },
			propertyFacts(true, false),
			{ left: span(lines), right: span(lines) },
		);
		assert.equal(links.length, 2);

		const [name, type] = links;
		const nameAt = lines[1].indexOf("lineIndex");
		assert.equal(name.left?.from, nameAt);
		assert.equal(name.left?.to, nameAt + "lineIndex".length);
		const typeAt = lines[1].indexOf("Map<number, Range[]>");
		assert.equal(type.left?.from, typeAt);
		assert.equal(type.left?.to, typeAt + "Map<number, Range[]>".length);
		// The NAME agrees fully (no percent); the TYPE is the partial fact.
		assert.equal(name.label, "property");
		assert.equal(type.label, "property type · 50%");
		assert.equal(name.tone, "same");
		assert.equal(type.tone, "same");
	});

	it("places a canonical type that is not written literally on the written expression", () => {
		const lines = ["{", "\tchangedUglies: t.boolean,", "}"];
		// `boolean?` is the canonical (optional-folded) spelling; it is not the
		// literal text, so the splitter anchors the written expression after the
		// colon (its trailing `,` trimmed).
		const links = factLinks(
			{ name: "changedUglies", left: { name: "changedUglies", type: "boolean?", line: 2 }, right: { name: "changedUglies", type: "boolean?", line: 2 } },
			propertyFacts(true, false),
			{ left: span(lines), right: span(lines) },
		);
		const type = links[1];
		const rest = lines[1].indexOf("t.boolean");
		assert.equal(type.left?.from, rest);
		assert.equal(type.left?.to, rest + "t.boolean".length);
	});

	it("prefers the literal type text when the canonical type names one", () => {
		const lines = ["{", "\tchangedUglies: t.boolean,", "}"];
		const links = factLinks(
			{ name: "changedUglies", left: { name: "changedUglies", type: "boolean", line: 2 }, right: { name: "changedUglies", type: "boolean", line: 2 } },
			propertyFacts(true, false),
			{ left: span(lines), right: span(lines) },
		);
		const type = links[1];
		const at = lines[1].indexOf("boolean");
		assert.equal(type.left?.from, at);
		assert.equal(type.left?.to, at + "boolean".length);
	});

	it("keeps only the owned end of a one-sided member", () => {
		const lines = ["{", "\tdetail: string;", "}"];
		const links = factLinks({ name: "detail", left: { name: "detail", type: "string", line: 2 }, right: null }, propertyFacts(false, false), { left: span(lines), right: span(lines) });
		assert.equal(links.length, 1);
		assert.equal(links[0].tone, "differs");
		assert.notEqual(links[0].left, null);
		assert.equal(links[0].right, null);
	});

	it("falls back to a name search when no source span is given", () => {
		const links = factLinks({ name: "lineIndex", left: { name: "lineIndex", type: "X", line: 2 }, right: { name: "lineIndex", type: "X", line: 2 } }, propertyFacts(true, true), {});
		assert.equal(links.length, 2);
		assert.equal(links[0].left?.from, undefined);
		assert.equal(links[1].left?.from, undefined);
	});

	it("derives a missing declaration line from the span when the parser reports none", () => {
		const lines = ["export const Store = t.model(\"Store\", {", "\tlineIndex: t.frozen<Map<number, Range[]>>(),", "});"];
		const links = factLinks(
			{ name: "lineIndex", left: { name: "lineIndex", type: "Map<number, Range[]>", line: 2 }, right: { name: "lineIndex", type: "Map<number, Range[]>" } },
			propertyFacts(true, true),
			{ left: span(lines), right: span(lines) },
		);
		const type = links[1];
		assert.equal(type.right?.line, 2);
		// The store side's canonical type is written inside `t.frozen<…>()`.
		const at = lines[1].indexOf("Map<number, Range[]>");
		assert.equal(type.right?.from, at);
		assert.equal(type.right?.to, at + "Map<number, Range[]>".length);
	});
});
