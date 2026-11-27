import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { writeJson } from "../node/json";

const stands: string[] = [];

const stand = (): string => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-json-"));
	stands.push(base);

	return base;
};

afterEach(() => {
	for (const dir of stands.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("writeJson — one document, record by record", () => {
	it("writes a document that parses back to the same shape", () => {
		const out = path.join(stand(), "nested", "catalog.json");
		writeJson(out, {
			version: 3,
			labels: { a: "x", b: null },
			records: [
				{ path: "a.ts", score: 0.5 },
				{ path: "b.ts", score: 1, tags: ["t"] },
			],
			empty: [],
		});

		expect(JSON.parse(fs.readFileSync(out, "utf8"))).toEqual({
			version: 3,
			labels: { a: "x", b: null },
			records: [
				{ path: "a.ts", score: 0.5 },
				{ path: "b.ts", score: 1, tags: ["t"] },
			],
			empty: [],
		});
		// Atomic write: the temporary file is gone, the target is not.
		expect(fs.existsSync(`${out}.tmp`)).toBe(false);
		expect(fs.readdirSync(path.dirname(out))).toEqual(["catalog.json"]);
	});

	it("refuses a value JSON cannot represent, before it opens the file", () => {
		const out = path.join(stand(), "catalog.json");
		fs.writeFileSync(out, "previous");

		expect(() => writeJson(out, { keep: 1, lost: undefined })).toThrow(TypeError);
		expect(() => writeJson(out, { records: [undefined] })).toThrow(TypeError);
		// The old document is untouched and no temporary file was left behind.
		expect(fs.readFileSync(out, "utf8")).toBe("previous");
		expect(fs.existsSync(`${out}.tmp`)).toBe(false);
	});
});
