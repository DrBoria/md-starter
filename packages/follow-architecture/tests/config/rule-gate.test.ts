import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { plugin } from "../../config";
import { projectsOpened } from "../../scan-run";
import { warmIndex } from "./warm-index";

// THE COLD CHECK. Before anything walks or parses, the rule asks whether this
// workspace's index can answer at all. A cold answer is one sentence on the file in
// front of the reader — no findings, no project, no write — plus the one background
// warm; on a fresh clone the first lint used to walk and parse the whole corpus inside
// the editor's ESLint server, and that is exactly what this check exists to prevent.

const CONFIG = `entities: []
rules:
  - id: unused-export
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
// The sibling rules' sentence, word for word: one cause, one message.
const COLD =
	"the architecture index is not built or is out of date for this workspace; run `pnpm index:warm` — this file is not checked until then";

type Report = { message: string; loc?: { start: { line: number } } };

const validate = (root: string, filename: string, options: Record<string, unknown> = {}): Report[] => {
	const reports: Report[] = [];
	const context = {
		options: [{ config: "architecture.yaml", exportPath: false, indexPath: path.join(root, ".turbo/md-index.jsonl"), ...options }],
		filename,
		getFilename: () => filename,
		report: (descriptor: Report) => reports.push(descriptor),
	};
	const visitors = plugin.rules[RULE].create(context);
	if (typeof visitors.Program === "function") visitors.Program({});

	return reports;
};

let made: string[] = [];
const repo = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-gate-"));
	made.push(root);
	fs.mkdirSync(path.join(root, "src"), { recursive: true });
	fs.writeFileSync(path.join(root, "architecture.yaml"), CONFIG);
	fs.writeFileSync(path.join(root, "src/other.ts"), "export const other = (): number => 2;\n");

	return root;
};

afterEach(() => {
	for (const root of made) fs.rmSync(root, { recursive: true, force: true });
	made = [];
});

describe("the rule does not build the index inside the editor", () => {
	it("a workspace with no index gets one message, no findings and no project", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");
		const index = path.join(root, ".turbo/md-index.jsonl");

		const reports = validate(root, file, { warmIndex: false });

		expect(reports.map((report) => report.message)).toEqual([COLD]);
		expect(reports[0]?.loc?.start.line).toBe(1);
		// No project was opened and the store was not even created: a cold answer is
		// the whole of the work.
		expect(projectsOpened()).toBe(0);
		expect(fs.existsSync(index)).toBe(false);
		// `warmIndex: false` never spawns: not even the "nothing started" line of the
		// guard appears.
		expect(fs.existsSync(path.join(root, ".turbo/md-code/index-warm.log"))).toBe(false);
	});

	it("a warm workspace is checked, and the file is not reported as unchecked", () => {
		const root = repo();
		warmIndex(root, path.join(root, ".turbo/md-index.jsonl"));
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");

		const reports = validate(root, file);

		expect(reports.map((report) => report.message)).not.toContain(COLD);
		expect(reports.map((report) => report.message).join("\n")).toContain("`helper` is never used");
	});

	it("an index built under another architecture is out of date, and says so", () => {
		const root = repo();
		warmIndex(root, path.join(root, ".turbo/md-index.jsonl"));
		// The architecture is part of what a record means: a record built from the old
		// file cannot answer for the new one.
		fs.writeFileSync(
			path.join(root, "architecture.yaml"),
			`${CONFIG.replace("nodes:", "  - id: second\n    infer:\n      - lines:\n          gt: 1000\n    report:\n      code: add\n      description: \"too long\"\nnodes:")}`,
		);
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");

		expect(validate(root, file, { warmIndex: false }).map((report) => report.message)).toEqual([COLD]);
	});

	it("`indexPath: false` keeps the in-process path, with no message", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");

		const reports = validate(root, file, { indexPath: false });

		expect(reports.map((report) => report.message)).not.toContain(COLD);
		expect(reports.map((report) => report.message).join("\n")).toContain("`helper` is never used");
	});
});
