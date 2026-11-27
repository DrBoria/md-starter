import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { writeCatalog } = require("../dist/utils.js");

// The component catalog of the whole workspace is larger than V8's maximum
// string length, so the document is streamed instead of built by one
// JSON.stringify call (`RangeError: Invalid string length`). The envelope keys
// and JSON validity are the contract; the layout is not.
describe("writeCatalog", () => {
	const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "cu-catalog-"));
	const components = [
		{ name: "Beta", tag: "div", path: "packages/Beta.tsx", line: 2, rootTags: ["div"] },
		{ name: "Alpha", tag: "span", path: "packages/Alpha.tsx", line: 1, rootTags: ["span"] },
	];

	it("keeps the generatedAt/components envelope and parses back", () => {
		const out = path.join(tmp(), "nested", "component-catalog.json");
		writeCatalog(out, components);

		const parsed = JSON.parse(fs.readFileSync(out, "utf8"));

		expect(typeof parsed.generatedAt).toBe("string");
		expect(parsed.components).toEqual(components);
	});

	it("writes record by record instead of one accumulated string", () => {
		const out = path.join(tmp(), "component-catalog.json");
		const spy = vi.spyOn(fs, "writeSync");
		try {
			writeCatalog(out, components);

			// {"generatedAt":…,"components":[ + one call per record + ]} ⇒ > 3 calls.
			expect(spy.mock.calls.length).toBeGreaterThan(3);
		} finally {
			spy.mockRestore();
		}

		expect(JSON.parse(fs.readFileSync(out, "utf8")).components).toHaveLength(2);
	});
});
