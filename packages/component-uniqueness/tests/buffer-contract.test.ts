import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { rules } = require("../dist/index.js");

// Same contract as the other two rules: the editor passes the BUFFER through
// `context.sourceCode.text`, and the finding has to follow it — both ways, without a
// save. The catalogue of the other files comes from disk; the file being linted never
// does.
const CARD = `import React from "react";

const Card = ({ title, body }: { title: string; body: string }) => (
	<article className="flex flex-col gap-2 rounded border p-4">
		<h3 className="text-lg font-semibold text-gray-900">{title}</h3>
		<p className="text-sm text-gray-600">{body}</p>
		<footer className="flex justify-end gap-2">
			<button className="rounded bg-blue-500 px-4 py-2 text-white">Read more</button>
		</footer>
	</article>
);

export default Card;
`;

const COPY = CARD.replaceAll("Card", "CardCopy");
const CLEAN = 'export const Empty = () => <div className="p-2">todo</div>;\n';
const DISK = 'export const Solo = () => <div className="p-1">solo</div>;\n';

const roots: string[] = [];
const workspace = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cu-buffer-"));
	roots.push(root);
	for (const dir of ["canon", "app"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
	fs.writeFileSync(path.join(root, "canon", "Card.tsx"), CARD);
	fs.writeFileSync(path.join(root, "app", "main.tsx"), DISK);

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
	componentsFolder: ["canon/"],
	exportPath: "reports/component-catalog.json",
	thresholds: { error: 0.4, warn: 0.2 },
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
	const handlers = rules["component-uniqueness"].create(context);
	if (handlers["Program:exit"]) handlers["Program:exit"]();

	return messages;
};

describe("the components rule judges the editor buffer", () => {
	it("flags a duplicate that exists only in the buffer, and drops it on revert", () => {
		const root = workspace();
		const fileRel = "app/main.tsx";

		expect(run(root, fileRel, DISK)).toEqual([]);

		const flagged = run(root, fileRel, COPY);
		expect(flagged.length).toBeGreaterThan(0);
		expect(flagged[0].data.canonName).toBe("Card");

		expect(run(root, fileRel, DISK)).toEqual([]);
		expect(fs.readFileSync(path.join(root, fileRel), "utf8")).toBe(DISK);
	});

	it("does not believe the disk when the buffer has cleaned the file up", () => {
		const root = workspace();
		const fileRel = "app/main.tsx";
		fs.writeFileSync(path.join(root, fileRel), COPY);

		expect(run(root, fileRel, COPY).length).toBeGreaterThan(0);
		expect(run(root, fileRel, CLEAN)).toEqual([]);
	});

	it("keeps the buffer out of the component index", () => {
		const root = workspace();
		const indexFile = path.join(root, ".turbo", "md-code", "file-index.jsonl");
		run(root, "app/main.tsx", COPY);

		// Only the canonical folders are indexed, and the linted file is never one of
		// them: a buffer-only component must not become a canonical fact.
		const index = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, "utf8") : "";
		expect(index.includes("CardCopy")).toBe(false);
		expect(index.includes("app/main.tsx")).toBe(false);
	});
});
