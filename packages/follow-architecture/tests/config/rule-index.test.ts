import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { loadArchitecture, repoOf } from "../../main";
import { collectFiles } from "../../utils/files";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "../../utils/pattern";
import { endRun, openRun, projectsOpened } from "../../scan-run";
import { runIndexed } from "../../index-run";
import { checkIndexed, registryFromIndex } from "../../index-file";
import { findRepoRoot, getRuleState, indexVerdict } from "../../config-state";
import { forgetIndexes, openIndexSection, writeSection, type Json } from "@md-code/utils/node/index-cache";
import type { Arch } from "../../entities/architecture";
import type { Finding } from "../../entities/findings";

// THE INDEX THE CLI WROTE IS THE INDEX THE RULE READS. The two entry points share
// one file, and a session that starts after `follow-architecture` has run must be
// as cheap as a second CLI run: no syntax, no re-extraction, and above all no
// second write — a rule that re-derived the facts would pay the CLI's whole cost
// on the first keystroke and hand every reader a file that changes under them.
// The three things pinned down here are exactly that promise: the CLI's sections
// answer for every file, the project is never opened, and not one byte of the
// index moves.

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

const FILES: Record<string, string> = {
	"src/used.ts": "export const used = 1;\n",
	"src/consumer.ts": 'import { used } from "./used";\n\nexport const consumer = used;\n',
	"src/alone.ts": "export const alone = 1;\n",
};

const SCOPE = { exts: DEFAULT_EXTS, ignoreDirs: DEFAULT_IGNORE_DIRS, ignoreGlobs: DEFAULT_IGNORE_PATHS };

type Fixture = { root: string; index: string };

const makeFixture = (): Fixture => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-rule-index-"));
	for (const [rel, text] of Object.entries(FILES)) {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	}
	fs.writeFileSync(path.join(root, "architecture.yaml"), CONFIG);

	return { root, index: path.join(root, ".turbo/md-code/file-index.jsonl") };
};

// The architecture AS THE RULE LOADS IT: the index fingerprint hashes the raw
// config, so a CLI run built from the same yaml is the only one whose records the
// rule may claim.
const archOf = (root: string): Arch => {
	const arch = loadArchitecture(path.join(root, "architecture.yaml"));
	arch.repoRoot = root;

	return arch;
};

// The CLI's own path: exactly what `main` runs, so the file it leaves behind is
// the file the rule meets in a real session.
const cliRun = (fixture: Fixture): { absFiles: string[]; findings: Finding[] } => {
	const arch = archOf(fixture.root);
	const absFiles = collectFiles(fixture.root, SCOPE);
	const repoFiles = absFiles.map((abs) => path.relative(fixture.root, abs));
	openRun({ repoRoot: fixture.root, arch, absFiles });
	const out = runIndexed({ arch, repoFiles, absFiles, scope: SCOPE, option: fixture.index, dedupe: new Map() });
	endRun();

	return { absFiles, findings: out?.findings ?? [] };
};

const sorted = (findings: readonly Finding[]): string[] => findings.map((finding) => JSON.stringify(finding)).sort();

let made: Fixture[] = [];

afterEach(() => {
	for (const fixture of made) fs.rmSync(fixture.root, { recursive: true, force: true });
	made = [];
});

describe("an index the CLI wrote", () => {
	const fixture = (): Fixture => {
		const one = makeFixture();
		made.push(one);

		return one;
	};

	it("answers the rule for every file without a project and without a write", () => {
		const one = fixture();
		const cold = cliRun(one);
		expect(cold.findings.length).toBeGreaterThan(0);
		const before = fs.readFileSync(one.index);
		// The rule's own state: the same options the products config hands it, so
		// the scope, the config and the index file are the ones a session uses.
		const state = getRuleState(one.root, { config: "architecture.yaml" });
		expect(state.index).not.toBeNull();
		const index = state.index;
		if (index === null) throw new Error("no index");
		// Every file of the scan is in the sections the CLI wrote — the light one
		// that the registry is built from, and the record one the checks read.
		const registry = registryFromIndex(index, state.arch, state.scanned, state.repoFiles);
		expect(registry.entitiesByFile.size).toBe(state.scanned.length);
		for (const abs of state.scanned) {
			const rel = path.relative(one.root, abs);
			const expected = sorted(cold.findings.filter((finding) => finding.file === rel));
			const got = sorted(checkIndexed(abs, { arch: state.arch, repoFiles: state.repoFiles, dedupe: state.dedupe, index }));
			expect(got).toEqual(expected);
		}
		// Nothing needed syntax, and nothing was written back.
		expect(projectsOpened()).toBe(0);
		expect(fs.readFileSync(one.index).equals(before)).toBe(true);
	});

	it("names one root however the caller spells it", () => {
		const one = fixture();
		// The same directory under a second name: a symlinked home is the everyday
		// case (`/home` → `/var/home`), and the CLI and the editor's server each
		// pick a side. The index is keyed by the root, so the two spellings must
		// become one before the root reaches the file.
		const alias = path.join(fs.realpathSync(os.tmpdir()), `${path.basename(one.root)}-alias`);
		fs.symlinkSync(fs.realpathSync(one.root), alias);
		made.push({ root: alias, index: one.index });
		const real = fs.realpathSync(one.root);
		expect(repoOf({ config: path.join(alias, "architecture.yaml") } as never, real)).toBe(real);
		expect(repoOf({ config: "architecture.yaml" } as never, alias)).toBe(real);
		expect(findRepoRoot(path.join(alias, "src"))).toBe(real);
	});

	it("writes the file it was given, not one next to it", () => {
		const one = fixture();
		cliRun(one);
		expect(fs.existsSync(one.index)).toBe(true);
		expect(fs.readdirSync(path.join(one.root, ".turbo"))).toEqual(["md-code"]);
	});
});

// ONE TOOL REFRESHING THE HEADER OF A CHANGED FILE IS NOT FRESHNESS FOR THE OTHERS.
// The record header (`m`, `s`, `h`) is shared by every section of one file, so the
// first tool that rewrites its own section of a changed file stamps that header with
// the new stat — and every section another tool left behind still describes the bytes
// before the change. The gate asked the header alone and answered `ready` (INDEX-9).
describe("a record another tool refreshed", () => {
	const fixture = (): Fixture => {
		const one = makeFixture();
		made.push(one);

		return one;
	};

	// The CLI's own path, with the stats it returned: the recovery and the run after
	// it are about what the run wrote, not only about what it found.
	const scan = (one: Fixture): NonNullable<ReturnType<typeof runIndexed>> => {
		const arch = archOf(one.root);
		const absFiles = collectFiles(one.root, SCOPE);
		const repoFiles = absFiles.map((abs) => path.relative(one.root, abs));
		openRun({ repoRoot: one.root, arch, absFiles });
		const out = runIndexed({ arch, repoFiles, absFiles, scope: SCOPE, option: one.index, dedupe: new Map() });
		endRun();
		if (out === null) throw new Error("no index run");

		return out;
	};

	// One more export, so the file is different without changing shape: the change has
	// to be a real one for the record's header to move.
	const EDITED = (rel: string): string => `${FILES[rel]}export const extra = 1;\n`;

	// Files the run indexed change, and the next tool to touch their records is NOT this
	// one: it stats each file (which is what a writer does before it writes, see
	// `flushChunk`) and stores its own section, which refreshes the shared header.
	const foreignWrite = (one: Fixture, rels: readonly string[]): void => {
		forgetIndexes();
		const opened = openIndexSection({ root: one.root, option: one.index });
		if (opened === null) throw new Error("no index");
		for (const rel of rels) {
			const abs = path.join(one.root, rel);
			fs.writeFileSync(abs, EDITED(rel));
			opened.handle.status(abs);
			writeSection<Json>({
				index: opened.handle,
				file: opened.file,
				name: "utils",
				v: 1,
				tool: "another-tool",
				entries: [{ path: abs, facts: [] }],
			});
		}
		forgetIndexes();
	};

	const options = (one: Fixture) => ({ config: "architecture.yaml", indexPath: one.index });

	it("cannot answer when every record an earlier run wrote has moved on", () => {
		const one = fixture();
		scan(one);
		expect(indexVerdict(one.root, options(one), "src/consumer.ts").state).toBe("ready");
		forgetIndexes();

		foreignWrite(one, Object.keys(FILES));
		// Every header says `unchanged` — the other writer saw to that — and the `fa`
		// sections still describe the old bytes. A workspace that has no answer left for
		// the sample is not ready, however fresh the headers look.
		expect(indexVerdict(one.root, options(one), "src/consumer.ts").state).toBe("cold");
		forgetIndexes();
	});

	it("reads that file again, then writes nothing at all on the run after it", () => {
		const one = fixture();
		const cold = scan(one);
		foreignWrite(one, ["src/alone.ts"]);

		// The change is re-read (the header alone no longer hides it), and the record is
		// written again with a stamp of the bytes it now describes.
		const recovered = scan(one);
		expect(recovered.stats.extracted).toBeGreaterThanOrEqual(1);
		expect(recovered.stats.written).toBeGreaterThanOrEqual(1);
		// The same answers as a run that derives them from scratch (an empty index reads
		// every file, which is what `--index off` does without the file).
		const plain = fixture();
		fs.writeFileSync(path.join(plain.root, "src/alone.ts"), EDITED("src/alone.ts"));
		expect(sorted(recovered.findings)).toEqual(sorted(scan(plain).findings));
		expect(sorted(recovered.findings)).not.toEqual(sorted(cold.findings));

		// One recompute, then quiet: the section the recovery wrote is stamped with the
		// stat it took before the read, so the next plan agrees with the file.
		const before = fs.readFileSync(one.index);
		const quiet = scan(one);
		expect(quiet.stats).toMatchObject({ mode: "warm", stale: 0, zone: 0, extracted: 0, written: 0, bytes: 0 });
		expect(fs.readFileSync(one.index).equals(before)).toBe(true);
	});

});
