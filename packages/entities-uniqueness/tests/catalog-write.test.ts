import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { writeJson } = require("../dist/utils.js");

// The entity catalog of the whole workspace is larger than V8's maximum string
// length, so the document is streamed instead of built by one JSON.stringify
// call (`RangeError: Invalid string length`). The envelope keys and JSON validity
// are the contract; the layout is not.
describe("writeJson (entity catalog)", () => {
	const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "eu-catalog-"));
	const envelope = {
		generatedAt: "2026-01-01T00:00:00.000Z",
		root: "/repo",
		files: 2,
		entityCount: 2,
		entities: [
			{ name: "Beta", sourceFile: "packages/beta.ts", line: 2, kind: "interface" },
			{ name: "Alpha", sourceFile: "packages/alpha.ts", line: 1, kind: "class" },
		],
	};

	it("keeps the catalog envelope and parses back", () => {
		const out = path.join(tmp(), "nested", "entities-catalog.json");
		writeJson(out, envelope);

		const parsed = JSON.parse(fs.readFileSync(out, "utf8"));

		expect(parsed.generatedAt).toBe(envelope.generatedAt);
		expect(parsed.entityCount).toBe(2);
		expect(parsed.entities).toEqual(envelope.entities);
	});

	it("writes record by record instead of one accumulated string", () => {
		const out = path.join(tmp(), "entities-catalog.json");
		const spy = vi.spyOn(fs, "writeSync");
		try {
			writeJson(out, envelope);

			// one call per envelope key + one per entity ⇒ more than the 5 keys.
			expect(spy.mock.calls.length).toBeGreaterThan(Object.keys(envelope).length);
		} finally {
			spy.mockRestore();
		}

		expect(JSON.parse(fs.readFileSync(out, "utf8")).entities).toHaveLength(2);
	});
});
