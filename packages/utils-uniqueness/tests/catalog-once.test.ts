import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { refreshCatalog } = require("../dist/self-catalog.js");
const { normalizeOptions } = require("../dist/config.js");

// The editor re-enters the rule for every keystroke. Building the catalogue must
// therefore happen ONCE per process while the sources stand still: the second call has
// to answer "nothing changed" from the file stats alone — opening the shared index
// costs seconds and a gigabyte of RSS, so it may only happen when a source moved.
const roots: string[] = [];
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "uu-once-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "utils"), { recursive: true });
	fs.writeFileSync(
		path.join(root, "utils", "money.ts"),
		"export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;\n",
	);
	fs.writeFileSync(
		path.join(root, "utils", "text.ts"),
		"export const upper = (text: string): string => text.toUpperCase();\n",
	);

	return root;
};

afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

const configFor = (root: string) =>
	normalizeOptions({
		root,
		utilsFolder: ["utils"],
		exportPath: "reports/utils-catalog.json",
	});

const catalogOf = (root: string) => path.join(root, "reports", "utils-catalog.json");

describe("the utils catalogue is built once per process", () => {
	it("writes it on the first call, then answers from the stats", () => {
		const root = workspace();
		const config = configFor(root);

		expect(refreshCatalog(config)).toBe(true);
		const first = fs.readFileSync(catalogOf(root), "utf8");
		expect(first).toContain("formatMoney");

		expect(refreshCatalog(config)).toBe(false);
		expect(fs.readFileSync(catalogOf(root), "utf8")).toBe(first);
	});

	it("rebuilds when a source file moves, then settles again", () => {
		const root = workspace();
		const config = configFor(root);
		refreshCatalog(config);
		expect(refreshCatalog(config)).toBe(false);

		fs.appendFileSync(
			path.join(root, "utils", "text.ts"),
			"export const lower = (text: string): string => text.toLowerCase();\n",
		);

		expect(refreshCatalog(config)).toBe(true);
		expect(fs.readFileSync(catalogOf(root), "utf8")).toContain("lower");
		expect(refreshCatalog(config)).toBe(false);
	});

	it("rebuilds when a canonical file is deleted", () => {
		const root = workspace();
		const config = configFor(root);
		refreshCatalog(config);
		expect(refreshCatalog(config)).toBe(false);

		fs.rmSync(path.join(root, "utils", "text.ts"));

		expect(refreshCatalog(config)).toBe(true);
		expect(fs.readFileSync(catalogOf(root), "utf8")).not.toContain("upper");
	});
});
