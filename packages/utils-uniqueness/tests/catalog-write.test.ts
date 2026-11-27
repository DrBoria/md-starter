import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { writeCatalog } = require("../dist/utils.js");

// A workspace-wide catalog (`--roots packages`) is larger than V8's maximum
// string length, so the whole document can never come out of one JSON.stringify
// call: that threw `RangeError: Invalid string length`. The writer streams the
// records instead; the contract that must survive is the envelope and the JSON
// validity, not the layout.
describe("writeCatalog", () => {
	const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "uu-catalog-"));
	const records = [
		{ name: "beta", path: "packages/beta.ts", line: 2, bodyTree: { type: "Block" } },
		{ name: "alpha", path: "packages/alpha.ts", line: 1, bodyTree: null },
	];

	it("keeps the generatedAt/utils envelope and parses back", () => {
		const out = path.join(tmp(), "nested", "utils-catalog.json");
		writeCatalog(out, records);

		const parsed = JSON.parse(fs.readFileSync(out, "utf8"));

		expect(typeof parsed.generatedAt).toBe("string");
		expect(parsed.utils).toEqual(records);
	});

	it("writes record by record instead of one accumulated string", () => {
		const out = path.join(tmp(), "utils-catalog.json");
		const spy = vi.spyOn(fs, "writeSync");
		try {
			writeCatalog(out, records);

			// {"generatedAt":…,"utils":[ + one call per record + ]} ⇒ > 3 calls.
			expect(spy.mock.calls.length).toBeGreaterThan(3);
		} finally {
			spy.mockRestore();
		}

		expect(JSON.parse(fs.readFileSync(out, "utf8")).utils).toHaveLength(2);
	});
});
