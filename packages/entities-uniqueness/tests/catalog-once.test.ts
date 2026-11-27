import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { refreshCatalog } = require("../dist/self-registry.js");
const { normalizeOptions } = require("../dist/config.js");

// The editor re-enters the rule for every keystroke: the registry has to be built
// once per process while the sources stand still, and rebuilt when one of them moves.
const roots: string[] = [];
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "eu-once-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "a"), { recursive: true });
	fs.writeFileSync(
		path.join(root, "a", "one.ts"),
		"export type Shape = { id: string; label: string; kind: number };\n",
	);

	return root;
};

afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

const configFor = (root: string) =>
	normalizeOptions({ root, roots: ["."], exportPath: "reports/entities-catalog.json" });

const catalogOf = (root: string) => path.join(root, "reports", "entities-catalog.json");

describe("the entities registry is built once per process", () => {
	it("writes it on the first call, then answers from the stats", () => {
		const root = workspace();
		const config = configFor(root);

		expect(refreshCatalog(config)).toBe(true);
		const first = fs.readFileSync(catalogOf(root), "utf8");
		expect(first).toContain("Shape");

		expect(refreshCatalog(config)).toBe(false);
		expect(fs.readFileSync(catalogOf(root), "utf8")).toBe(first);
	});

	it("rebuilds when an entity is added to an existing file", () => {
		const root = workspace();
		const config = configFor(root);
		refreshCatalog(config);
		expect(refreshCatalog(config)).toBe(false);

		fs.appendFileSync(path.join(root, "a", "one.ts"), "export type Slot = { at: string; size: number };\n");

		expect(refreshCatalog(config)).toBe(true);
		expect(fs.readFileSync(catalogOf(root), "utf8")).toContain("Slot");
		expect(refreshCatalog(config)).toBe(false);
	});

	it("rebuilds when a file that carried an entity is deleted", () => {
		const root = workspace();
		fs.writeFileSync(path.join(root, "a", "two.ts"), "export type Gone = { note: string; once: boolean };\n");
		const config = configFor(root);
		refreshCatalog(config);
		expect(fs.readFileSync(catalogOf(root), "utf8")).toContain("Gone");

		fs.rmSync(path.join(root, "a", "two.ts"));

		expect(refreshCatalog(config)).toBe(true);
		expect(fs.readFileSync(catalogOf(root), "utf8")).not.toContain("Gone");
	});
});
