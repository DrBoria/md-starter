import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { refreshCatalog } = require("../dist/self-catalog.js");
const { normalizeOptions } = require("../dist/config.js");

// The editor re-enters the rule for every keystroke: the catalogue has to be built
// once per process while the sources stand still, and rebuilt when one of them moves.
const CARD = 'export const Card = ({ title }: { title: string }) => <article className="p-4">{title}</article>;\n';
const BADGE = 'export const Badge = ({ label }: { label: string }) => <span className="rounded">{label}</span>;\n';

const roots: string[] = [];
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cu-once-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "canon"), { recursive: true });
	fs.writeFileSync(path.join(root, "canon", "Card.tsx"), CARD);

	return root;
};

afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

const configFor = (root: string) =>
	normalizeOptions({ root, componentsFolder: ["canon/"], exportPath: "reports/component-catalog.json" });

const catalogOf = (root: string) => path.join(root, "reports", "component-catalog.json");

describe("the components catalogue is built once per process", () => {
	it("writes it on the first call, then answers from the stats", () => {
		const root = workspace();
		const config = configFor(root);

		expect(refreshCatalog(config)).toBe(true);
		const first = fs.readFileSync(catalogOf(root), "utf8");
		expect(first).toContain("Card");

		expect(refreshCatalog(config)).toBe(false);
		expect(fs.readFileSync(catalogOf(root), "utf8")).toBe(first);
	});

	it("rebuilds when a component file changes, and picks up its new component", () => {
		const root = workspace();
		const config = configFor(root);
		refreshCatalog(config);
		expect(refreshCatalog(config)).toBe(false);

		fs.appendFileSync(path.join(root, "canon", "Card.tsx"), BADGE);

		expect(refreshCatalog(config)).toBe(true);
		const after = fs.readFileSync(catalogOf(root), "utf8");
		expect(after).toContain("Badge");
		// The structure, not only the name: a stale parse would still list `Badge`
		// (the canon walk supplies names) while carrying the old tree.
		expect(after).toContain('"span"');
		expect(refreshCatalog(config)).toBe(false);
	});

	it("rebuilds when a component file is deleted", () => {
		const root = workspace();
		fs.writeFileSync(path.join(root, "canon", "Badge.tsx"), BADGE);
		const config = configFor(root);
		refreshCatalog(config);
		expect(refreshCatalog(config)).toBe(false);

		fs.rmSync(path.join(root, "canon", "Badge.tsx"));

		expect(refreshCatalog(config)).toBe(true);
		expect(fs.readFileSync(catalogOf(root), "utf8")).not.toContain("Badge");
	});
});
