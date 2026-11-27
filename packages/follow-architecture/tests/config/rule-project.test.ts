import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { plugin } from "../../config";
import { projectsOpened } from "../../scan-run";
import { warmIndex } from "./warm-index";

// THE REPO'S PROJECT IS NOT THE PRICE OF A LINT. ESLint calls the rule once per
// file; a session that parsed the repo for the first file paid ~40 s and ~2 GB
// before it could answer, and every later file inherited that. The index already
// holds the answer for a file the scan checked and kept: facts, literals' places
// and the checker's answers included. For a file the index cannot answer for, the
// rule reads it in a project built from that file and its imports — not the repo.
// The repo's own project is opened only when the run has no index at all (the CLI
// with `--index off`), where narrowing has nothing to go on.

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

const optionsOf = (root: string, index: boolean = true) => ({
	config: "architecture.yaml",
	exportPath: false as const,
	indexPath: index ? path.join(root, ".turbo/md-index.jsonl") : (false as const),
});

// One validation, exactly as ESLint drives the rule: `create()` once per document.
const validate = (root: string, filename: string, index: boolean = true): string[] => {
	const reports: string[] = [];
	const context = {
		options: [optionsOf(root, index)],
		filename,
		getFilename: () => filename,
		report: (descriptor: { message: string }) => reports.push(descriptor.message),
	};
	const visitors = plugin.rules[RULE].create(context);
	if (typeof visitors.Program === "function") visitors.Program({});

	return reports;
};

let made: string[] = [];
// A warm workspace whose index knows `src/other.ts` only: the gate is satisfied, and
// the file each case is about is one the index cannot answer for.
const repo = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-project-"));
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

describe("the rule and the repo's project", () => {
	it("answers a file the index cannot answer for without opening the repo's project, and says the same twice", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");

		const first = validate(root, file);
		// The index holds no record of the file, so the answer comes from a project
		// built from the file and its imports — the repo as a whole is not parsed,
		// and the answer is not stored back.
		expect(projectsOpened()).toBe(0);
		expect(first.join("\n")).toContain("`helper` is never used");

		const second = validate(root, file);
		// Nothing was stored, so the second look asks the same question again and
		// builds the same small project. The counter starts empty at every validation.
		expect(projectsOpened()).toBe(0);
		expect(second).toEqual(first);
	});

	it("opens the repo's project when the run has no index at all", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");

		const reports = validate(root, file, false);
		// No index: there is nothing to narrow the project with, and the whole repo
		// is what answers.
		expect(projectsOpened()).toBe(1);
		expect(reports.join("\n")).toContain("`helper` is never used");
	});

	it("keeps the answers that only the project could give", () => {
		const root = repo();
		const file = path.join(root, "src/a.ts");
		fs.writeFileSync(file, "export const helper = (): number => 1;\n");

		const first = validate(root, file);
		// The architecture declares no entity for `src`: that answer is asked of the
		// run's project. A re-check without it would quietly drop the finding.
		expect(first.join("\n")).toContain("`helper` has no entity");
		expect(validate(root, file)).toEqual(first);
	});
});
