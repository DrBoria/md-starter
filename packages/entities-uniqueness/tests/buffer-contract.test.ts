import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { rules } = require("../dist/index.js");

// The editor passes the BUFFER (`context.sourceCode.text`); the catalogue of the other
// files comes from disk. A duplicate added in the buffer must be flagged, one removed
// in the buffer must go away — with no save in between.
const SHAPE = ["export interface DupShape {", "  alpha: number;", "  beta: string;", "  gamma: boolean;", "}", ""].join(
	"\n",
);
const CLEAN = "export interface Solo { id: string }\n";

const roots: string[] = [];
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "eu-buffer-"));
	roots.push(root);
	for (const rel of ["packages/a/one.ts", "packages/b/two.ts"]) {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, SHAPE, "utf8");
	}

	return root;
};

afterAll(() => {
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

// The buffer contract is about the document, not the shared index: this fixture has
// no corpus to warm, so the rule is told to parse inline.
const optionsFor = (root: string) => ({
	indexPath: "off",
	root,
	roots: ["packages"],
	exportPath: "reports/entities-catalog.json",
});

const run = (root: string, fileRel: string, text: string) => {
	const filename = path.join(root, fileRel);
	const messages: Array<{ messageId: string; data: Record<string, string> }> = [];
	const context = {
		filename,
		cwd: root,
		options: [optionsFor(root)],
		getFilename: () => filename,
		sourceCode: { text },
		report: (descriptor: { messageId: string; data: Record<string, string> }) => messages.push(descriptor),
	};
	const handlers = rules["entities-uniqueness"].create(context);
	if (handlers["Program:exit"]) handlers["Program:exit"]();

	return messages;
};

describe("the entities rule judges the editor buffer", () => {
	it("flags a duplicate that exists only in the buffer, and drops it on revert", () => {
		const root = workspace();
		const fileRel = "packages/a/one.ts";
		fs.writeFileSync(path.join(root, fileRel), CLEAN);

		expect(run(root, fileRel, CLEAN)).toEqual([]);

		const flagged = run(root, fileRel, SHAPE);
		expect(flagged).toHaveLength(1);
		expect(flagged[0].data.path).toBe("packages/b/two.ts");

		expect(run(root, fileRel, CLEAN)).toEqual([]);
		expect(fs.readFileSync(path.join(root, fileRel), "utf8")).toBe(CLEAN);
	});

	it("does not believe the disk when the buffer has cleaned the file up", () => {
		const root = workspace();
		const fileRel = "packages/a/one.ts";

		expect(run(root, fileRel, SHAPE)).toHaveLength(1);
		expect(run(root, fileRel, CLEAN)).toEqual([]);
	});

	it("keeps the buffer's own file out of the shared index", () => {
		const root = workspace();
		const indexFile = path.join(root, ".turbo", "md-code", "file-index.jsonl");
		// The buffer of `one.ts` holds an interface the disk copy does not have.
		run(root, "packages/a/one.ts", `${SHAPE}\nexport interface OnlyInBuffer { z: 1 }\n`);

		const index = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, "utf8") : "";
		expect(index.includes("OnlyInBuffer")).toBe(false);
	});
});
