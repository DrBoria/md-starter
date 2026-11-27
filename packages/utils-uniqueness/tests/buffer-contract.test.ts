import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const plugin = require("../dist/index.js");
const { parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");

// The rule is fed the editor BUFFER (`context.sourceCode.text`), never the file on
// disk. These cases pin that contract from both sides: a duplicate that exists only
// in the buffer has to be flagged, and a duplicate the buffer no longer contains has
// to go away — while the file on disk and the catalog stay exactly as they were.
const rule = plugin.rules["utils-uniqueness"];

const CANON = "export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;\n";
const DISK = "export const relay = (text: string): string => text.toUpperCase();\n";
const COPY = CANON.replaceAll("formatMoney", "formatCash").replaceAll("cents", "amount");

const roots: string[] = [];
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "uu-buffer-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "utils"), { recursive: true });
	fs.mkdirSync(path.join(root, "app"), { recursive: true });
	fs.mkdirSync(path.join(root, "reports"), { recursive: true });
	fs.writeFileSync(path.join(root, "utils", "money.ts"), CANON);
	fs.writeFileSync(path.join(root, "app", "main.ts"), DISK);

	const utils = parseFunctions(path.join(root, "utils", "money.ts")).map((d: { line: number }) => ({
		...buildCandidate(d, {}),
		path: "utils/money.ts",
	}));
	fs.writeFileSync(path.join(root, "reports", "utils-catalog.json"), JSON.stringify({ generatedAt: "test", utils }));

	return root;
};

afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

const optionsFor = (root: string) => ({
	root,
	utilsFolder: ["utils"],
	exportPath: "reports/utils-catalog.json",
	// The catalog is the fixture above: the refresh would overwrite it with the same
	// content and only add noise here.
	cache: false,
	thresholds: { error: 0.7, warn: 0.6 },
});

// The ESLint rule context the editor builds: the text comes from the buffer.
const run = (root: string, fileRel: string, text: string) => {
	const filename = path.join(root, fileRel);
	const messages: Array<{ message: string }> = [];
	const context = {
		filename,
		cwd: root,
		options: [optionsFor(root)],
		getFilename: () => filename,
		sourceCode: { text },
		report: (descriptor: { message: string }) => messages.push(descriptor),
	};
	const handlers = rule.create(context);
	handlers["Program:exit"]();

	return messages;
};

describe("the utils rule judges the editor buffer", () => {
	it("flags a duplicate that exists only in the buffer, and drops it on revert", () => {
		const root = workspace();
		const fileRel = "app/main.ts";

		expect(run(root, fileRel, DISK)).toEqual([]);

		const flagged = run(root, fileRel, `${DISK}\n${COPY}`);
		expect(flagged.length).toBeGreaterThan(0);
		expect(flagged[0].message).toContain("`formatMoney`");

		// The buffer is back to what the disk holds: the finding is gone, with no save
		// and no re-read of the file.
		expect(run(root, fileRel, DISK)).toEqual([]);
		expect(fs.readFileSync(path.join(root, fileRel), "utf8")).toBe(DISK);
	});

	it("does not believe the disk when the buffer has cleaned the file up", () => {
		const root = workspace();
		const fileRel = "app/main.ts";
		fs.writeFileSync(path.join(root, fileRel), `${DISK}\n${COPY}`);

		expect(run(root, fileRel, `${DISK}\n${COPY}`).length).toBeGreaterThan(0);
		// The duplicate is deleted in the editor, not saved yet: nothing to report.
		expect(run(root, fileRel, DISK)).toEqual([]);
	});

	it("keeps the buffer out of the index", () => {
		const root = workspace();
		const indexFile = path.join(root, ".turbo", "md-code", "file-index.jsonl");
		const runWithIndex = (text: string) => {
			const filename = path.join(root, "app/main.ts");
			const context = {
				filename,
				cwd: root,
				options: [{ ...optionsFor(root), cache: true }],
				getFilename: () => filename,
				sourceCode: { text },
				report: () => {},
			};
			const handlers = rule.create(context);
			handlers["Program:exit"]();
		};

		runWithIndex(`${DISK}\n${COPY}`);
		// Only files in the canonical folder are indexed, and the file being linted is
		// never one of them: the buffer cannot leak into the shared facts.
		const index = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, "utf8") : "";
		expect(index.includes("formatCash")).toBe(false);
		expect(index.includes("app/main.ts")).toBe(false);
	});
});
