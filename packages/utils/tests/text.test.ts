import { describe, expect, it } from "vitest";

import { ellipsisPath, languageOf, offsetAfterKey, splitWords, tail, titleCase } from "../text/index.js";

describe("splitWords — a written name in its words", () => {
	it("breaks camelCase and PascalCase at the capital letters", () => {
		expect(splitWords("userProfile")).toEqual(["user", "Profile"]);
		expect(splitWords("UserProfile")).toEqual(["User", "Profile"]);
		expect(splitWords("parseHTTPResponse")).toEqual(["parse", "HTTP", "Response"]);
	});

	it("breaks at separators", () => {
		expect(splitWords("billing-address")).toEqual(["billing", "address"]);
		expect(splitWords("billing_address")).toEqual(["billing", "address"]);
		expect(splitWords("billing address")).toEqual(["billing", "address"]);
	});

	it("leaves the capital letters alone when camel is off", () => {
		expect(splitWords("createUser", { camel: false, separator: /-/ })).toEqual(["createUser"]);
		expect(splitWords("billing-address", { camel: false, separator: /-/ })).toEqual(["billing", "address"]);
	});

	it("has no words in an empty name", () => {
		expect(splitWords("")).toEqual([]);
		expect(splitWords("---")).toEqual([]);
	});
});

describe("titleCase — words with a capital first letter", () => {
	it("capitalises every word and lowers the rest", () => {
		expect(titleCase("userProfile")).toBe("User Profile");
		expect(titleCase("USER_PROFILE")).toBe("User Profile");
		expect(titleCase("billing-address")).toBe("Billing Address");
	});

	it("follows the rule it is given", () => {
		expect(titleCase("createUser", { camel: false, separator: /-/ })).toBe("Createuser");
	});
});

describe("offsetAfterKey — where a value starts", () => {
	it("finds a quoted key", () => {
		expect(offsetAfterKey("name", '  name: "x",')).toBe(7);
	});

	it("finds a quoted key that needs escaping", () => {
		expect(offsetAfterKey("a.b", "  'a.b': 1,")).toBe(8);
	});

	it("finds a bare key with an optional marker", () => {
		expect(offsetAfterKey("name", "name?: 1")).toBe(6);
	});

	it("answers null when the line has no such key", () => {
		expect(offsetAfterKey("name", "  other: 1,")).toBeNull();
	});

	it("does not match a longer name that ends with the key", () => {
		expect(offsetAfterKey("name", "  firstName: 1,")).toBeNull();
		expect(offsetAfterKey("name", "  userName: 1,")).toBeNull();
	});
});

describe("languageOf — the language a file path is written in", () => {
	it("reads the extension", () => {
		expect(languageOf("a/b.tsx")).toBe("tsx");
		expect(languageOf("a/b.ts")).toBe("typescript");
		expect(languageOf("a/b.jsx")).toBe("jsx");
		expect(languageOf("a/b.MJS")).toBe("javascript");
		expect(languageOf("a/b.json")).toBe("json");
	});

	it("falls back to typescript for anything unknown", () => {
		expect(languageOf("README")).toBe("typescript");
		expect(languageOf("a/b.md")).toBe("typescript");
		expect(languageOf(null)).toBe("typescript");
		expect(languageOf(undefined)).toBe("typescript");
	});
});

describe("ellipsisPath — the end of a path", () => {
	it("keeps the last segments and marks the cut", () => {
		expect(ellipsisPath("packages/components/atoms/Input/index.tsx", 2)).toBe("…/Input/index.tsx");
		expect(ellipsisPath("a/b/c/d", 3)).toBe("…/b/c/d");
	});

	it("returns a path with keep segments or fewer whole", () => {
		expect(ellipsisPath("a/b/c")).toBe("a/b/c");
		expect(ellipsisPath("a/b/c", 4)).toBe("a/b/c");
		expect(ellipsisPath(null)).toBe("");
	});
});

describe("tail — the interesting end of a compound id", () => {
	it("drops the part before the first colon", () => {
		expect(tail("app/x.ts:12:applyOrder")).toBe("12:applyOrder");
	});

	it("keeps a value without a colon whole", () => {
		expect(tail("applyOrder")).toBe("applyOrder");
	});

	it("cuts a long tail with an ellipsis", () => {
		expect(tail("f.ts:0123456789", 5)).toBe("01234…");
		expect(tail("x", 5)).toBe("x");
	});
});
