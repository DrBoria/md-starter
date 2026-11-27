import { describe, expect, it } from "vitest";

import { offsetAfterKey, splitWords, titleCase } from "../text/index.js";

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
