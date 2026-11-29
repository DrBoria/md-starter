import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { plugin } from "../../config";
import { getRuleState } from "../../config-state";
import { loadArchitecture } from "../../main";
import { checkIndexed } from "../../index-file";
import { checkFile } from "../../pipeline";
import { endRun, openRun, projectsOpened, wholeRepoProject } from "../../scan-run";
import { runIndexed } from "../../index-run";
import { collectFiles } from "../../utils/files";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "../../utils/pattern";
import type { Arch } from "../../entities/architecture";

// THE FIRST CHECK OF A FILE THE INDEX CANNOT ANSWER FOR IS STILL ONE FILE.
//
// ESLint calls the rule once per file, and a session's first keystroke lands on a
// file the index has no record for (new, or edited since the scan). That file has
// to be read — but reading ONE file must not build the repo's project over every
// source file: the file plus its import closure answers the same questions, and
// the repo's project is what made the first edit cost seconds and gigabytes.
//
// The other half is the protection: the rule may not turn the editor's answer
// into the CLI's next one. Nothing here writes the index, so a CLI run over the
// same tree answers the same with the index as with it turned off.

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

const FILES: Record<string, string> = {
	"src/used.ts": "export const used = 1;\n",
	"src/consumer.ts": 'import { used } from "./used";\n\nexport const consumer = used;\n',
	"src/alone.ts": "export const alone = 1;\n",
};

const SCOPE = { exts: DEFAULT_EXTS, ignoreDirs: DEFAULT_IGNORE_DIRS, ignoreGlobs: DEFAULT_IGNORE_PATHS };

type Fixture = { root: string; index: string };

const makeFixture = (): Fixture => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-first-check-"));
	for (const [rel, text] of Object.entries(FILES)) {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	}
	fs.writeFileSync(path.join(root, "architecture.yaml"), CONFIG);

	return { root, index: path.join(root, ".turbo/md-code/file-index.jsonl") };
};

const archOf = (root: string): Arch => {
	const arch = loadArchitecture(path.join(root, "architecture.yaml"));
	arch.repoRoot = root;

	return arch;
};

// The CLI's own path, so the file it leaves behind is the file the rule meets.
const cliRun = (fixture: Fixture, option: string | false): string[] => {
	const arch = archOf(fixture.root);
	const absFiles = collectFiles(fixture.root, SCOPE);
	const repoFiles = absFiles.map((abs) => path.relative(fixture.root, abs));
	openRun({ repoRoot: fixture.root, arch, absFiles });
	const out = runIndexed({ arch, repoFiles, absFiles, scope: SCOPE, option, dedupe: new Map() });
	endRun();

	return (out?.findings ?? []).map((finding) => JSON.stringify(finding)).sort();
};

const optionsOf = (root: string) => ({
	config: "architecture.yaml",
	exportPath: false as const,
	indexPath: path.join(root, ".turbo/md-code/file-index.jsonl"),
});

// One validation, exactly as ESLint drives the rule: `create()` once per document.
const validate = (root: string, filename: string): string[] => {
	const reports: string[] = [];
	const context = {
		options: [optionsOf(root)],
		filename,
		getFilename: () => filename,
		report: (descriptor: { message: string }) => reports.push(descriptor.message),
	};
	const visitors = plugin.rules[RULE].create(context);
	if (typeof visitors.Program === "function") visitors.Program({});

	return reports;
};

let made: Fixture[] = [];

afterEach(() => {
	for (const fixture of made) fs.rmSync(fixture.root, { recursive: true, force: true });
	made = [];
});

describe("the first check of a file the index cannot answer for", () => {
	const fixture = (): Fixture => {
		const one = makeFixture();
		made.push(one);

		return one;
	};

	// The file appears AFTER the scan, so the index holds no record for it: exactly
	// the first keystroke of a session.
	const lateFile = (one: Fixture): string => {
		const late = path.join(one.root, "src/late.ts");
		fs.writeFileSync(late, 'import { used } from "./used";\n\nexport const late = used;\n');

		return late;
	};

	it("reads that file in its own closure: the repo's project is never opened", () => {
		const one = fixture();
		cliRun(one, one.index);
		const before = fs.readFileSync(one.index);
		const reports = validate(one.root, lateFile(one));
		expect(reports.join("\n")).toContain("`late` is never used");
		// The counter starts empty at every validation, so a project opened here reads 1.
		expect(projectsOpened()).toBe(0);
		// And the answer is not handed to the CLI: not one byte of the index moved.
		expect(fs.readFileSync(one.index).equals(before)).toBe(true);
	});

	it("answers exactly what the repo's project would, without opening it", () => {
		const one = fixture();
		cliRun(one, one.index);
		const late = lateFile(one);
		const state = getRuleState(one.root, { config: "architecture.yaml" });
		const index = state.index;
		if (index === null) throw new Error("no index");
		// The file has no record, so this is the disk path the closure serves.
		const fromClosure = checkIndexed(late, { arch: state.arch, repoFiles: state.repoFiles, dedupe: new Map(), index })
			.map((finding) => finding.message)
			.sort();
		expect(projectsOpened()).toBe(0);
		// Asked afterwards, deliberately: the project below is opened by this call
		// and by nothing else, so the two answers are the only difference between
		// the runs.
		const fromProject = checkFile(late, state.arch, wholeRepoProject(), state.repoFiles, new Map())
			.map((finding) => finding.message)
			.sort();
		expect(fromProject.length).toBeGreaterThan(0);
		expect(fromClosure).toEqual(fromProject);
	});
});
