import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { plugin } from "../../config";
import { warmIndex } from "./warm-index";
import { getRuleState } from "../../config-state";

// THE EDITOR'S TEXT, NOT THE FILE'S. ESLint hands a rule the text it was asked to
// lint — on an unsaved change that is the buffer, and the buffer is what the reader
// is looking at. Two things follow, and both are pinned down here:
//
//   * findings describe the buffer, not the copy on disk (a rule that read the file
//     reported a declaration the reader had already deleted, and kept reporting it
//     after the save);
//   * the index is not written at all — not from a buffer, and not for the copy on
//     disk either: a record would answer for a version nobody can see, and an answer
//     the rule computes for one editor session must not become fresh for the CLI.
//
// `dedupe` is the other half of the same story: it keeps one validation from
// reporting the same thing twice, and must not survive into the next validation —
// otherwise an unchanged file reports once per session and then goes quiet.

const CONFIG = `entities: []
rules:
  - id: unused-export
    dedupeBy:
      - dir: src
    infer:
      - references:
          usedIn:
            length:
              equals: 0
    report:
      code: add
      description: "\`{name}\` is never used"
nodes:
  - slug: root
    name: .
    children: ["**"]
`;

const RULE = "follow-architecture";

type Validation = { text?: string; filename: string; reports: string[] };

const optionsOf = (root: string) => ({
	config: "architecture.yaml",
	exportPath: false as const,
	indexPath: path.join(root, ".turbo/md-index.jsonl"),
});

const validate = (root: string, filename: string, text?: string): Validation => {
	const reports: string[] = [];
	const context = {
		options: [optionsOf(root)],
		filename,
		getFilename: () => filename,
		report: (descriptor: { message: string }) => reports.push(descriptor.message),
		...(text === undefined ? {} : { sourceCode: { text } }),
	};
	const visitors = plugin.rules[RULE].create(context);
	if (typeof visitors.Program === "function") visitors.Program({});

	return { text, filename, reports };
};

let made: string[] = [];
// A warm workspace: the index knows `src/other.ts`, the file each case is about does
// not exist yet, so the rule's gate is satisfied and nothing about the case is read
// from the index.
const repo = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-buffer-"));
	made.push(root);
	fs.mkdirSync(path.join(root, "src"), { recursive: true });
	fs.writeFileSync(path.join(root, "architecture.yaml"), CONFIG);
	fs.writeFileSync(path.join(root, "src/other.ts"), "export const other = (): number => 2;\n");
	warmIndex(root, path.join(root, ".turbo/md-index.jsonl"));

	return root;
};

afterEach(() => {
	for (const root of made) fs.rmSync(root, { recursive: true, force: true });
	made = [];
});

describe("the ESLint rule reads the text it was given", () => {
	it("reports the buffer, and writes nothing to the index", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");
		const index = path.join(root, ".turbo/md-index.jsonl");
		// The index exists and its bytes are the measure: the rule reads a file it
		// cannot answer for in a project built from the file's own imports and does
		// not put the answer back, so not one byte of the store changes.
		const before = fs.readFileSync(index);
		const fromDisk = validate(root, file);
		expect(fromDisk.reports.join("\n")).toContain("`helper` is never used");
		expect(fs.readFileSync(index).equals(before)).toBe(true);

		// The buffer deleted the declaration. The file on disk still has it.
		const fromBuffer = validate(root, file, "export {};\n");

		expect(fromBuffer.reports.join("\n")).not.toContain("`helper`");
		// Still nothing written: a record of the buffer would answer for text
		// nobody can see.
		expect(fs.readFileSync(index).equals(before)).toBe(true);
	});

	it("after the save, the file itself answers for the new text", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");
		validate(root, file, "export {};\n");
		fs.writeFileSync(file, "export {};\n");
		const afterSave = validate(root, file);

		expect(afterSave.reports.join("\n")).not.toContain("`helper`");
	});

	// What a validation leaves behind is nothing: the store that keeps one file from
	// reporting the same place twice must not outlive it, or the second look at an
	// unchanged file goes quiet.
	it("starts every validation with an empty dedupe store", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");
		const state = getRuleState(root, optionsOf(root));
		state.dedupe.set("left by an earlier validation", true);
		validate(root, file);

		expect(state.dedupe.size).toBe(0);
	});

	it("two validations of one file say the same thing", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");
		const first = validate(root, file).reports;
		const second = validate(root, file).reports;

		expect(second).toEqual(first);
		expect(second.length).toBeGreaterThan(0);
	});
});
