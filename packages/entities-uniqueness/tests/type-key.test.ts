import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { normalizeTypeString, typeKey, typesAgree } = require(
	path.resolve(__dirname, "..", "dist", "matcher", "type-key.js"),
);

// SPACING IS NOT PART OF A TYPE: the same canonical type may be spelled with or
// without spaces around punctuation depending on which normalizer produced it.
// The comparison key collapses whitespace, so equal types agree byte-for-byte.
describe("type-key normalizes whitespace before comparing", () => {
	it("Map<number, Range[]> ≡ Map<number,Range[]> (spacing after the comma differs)", () => {
		expect(typesAgree("Map<number, Range[]>", "Map<number,Range[]>")).toBe(true);
	});

	it("a | b ≡ a|b (spaces around a union)", () => {
		expect(typesAgree("a | b", "a|b")).toBe(true);
	});

	it("string ≠ number (different base types still disagree)", () => {
		expect(typesAgree("string", "number")).toBe(false);
	});

	it("optionality is still stripped: string? ≡ string", () => {
		expect(typesAgree("string?", "string")).toBe(true);
	});

	it("keeps a meaningful space between keywords (keyof Foo ≠ keyofFoo)", () => {
		expect(typeKey("keyof Foo")).toBe("keyof Foo");
		expect(typesAgree("keyof Foo", "keyofFoo")).toBe(false);
	});

	it("normalizeTypeString is a pure, exported string util", () => {
		expect(normalizeTypeString("Map<number, Range[]>")).toBe("Map<number,Range[]>");
		expect(normalizeTypeString("  { a : T ; b : U }  ")).toBe("{a:T;b:U}");
		expect(normalizeTypeString("string ?")).toBe("string");
	});
});
