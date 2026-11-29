import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { buildArchitecture } from "../../main";
import { collectFiles } from "../../utils/files";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "../../utils/pattern";
import { endRun, openRun } from "../../scan-run";
import { runIndexed, type RunOut } from "../../index-run";
import type { Arch } from "../../entities/architecture";
import type { Finding } from "../../entities/findings";

// The index is a CACHE of per-file answers, never a second source of truth: a run
// that reads it must produce the findings a run that reads every file produces.
// Each case below states a situation, runs the same repo twice (once with a cold
// index, once with the one left by the first run) and compares the findings.

const FILES = {
	"src/theme.ts": `export const theme = { colors: { status: { ok: "#0f0" } } };\n`,
	"src/consumer.ts": `import { theme } from "./theme";\n\nexport const colors = theme.colors;\n`,
	"src/alone.ts": `export const aloneHelper = (): number => 1;\n`,
	"src/other/alpha.ts": `export const alphaHelper = (): number => 2;\n`,
	"src/other/beta.ts": `export const betaHelper = (): number => 3;\n`,
};

const ENTITYS = [{ slug: "theme", infer: [{ name: { equals: "theme" } }] }];

const RULES = [
	{
		id: "proper-values",
		when: { entity: { theme: { length: { gt: 0 } } } },
		infer: [{ references: { usedIn: { length: { gte: 0 } } } }],
		report: { code: "rewrite", description: "`{name}` has a reading" },
	},
	{
		id: "unused-export",
		infer: [{ references: { usedIn: { length: { equals: 0 } } } }],
		report: { code: "add", description: "`{name}` is never used" },
	},
];

const SCOPE = { exts: DEFAULT_EXTS, ignoreDirs: DEFAULT_IGNORE_DIRS, ignoreGlobs: DEFAULT_IGNORE_PATHS };

type Fixture = { root: string; index: string };

const makeFixture = (): Fixture => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-scan-index-"));
	for (const [rel, text] of Object.entries(FILES)) {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	}

	return { root, index: path.join(root, ".turbo/md-code/file-index.jsonl") };
};

const archOf = (root: string): Arch => {
	const arch = buildArchitecture({
		nodes: { root: { slug: "root", name: ".", children: ["**"] } },
		entities: ENTITYS,
		rules: RULES,
	});
	arch.repoRoot = root;

	return arch;
};

// One whole scan of the fixture, in process: the same entry point the command
// line uses, minus the report.
const scan = (fixture: Fixture, option: string | boolean): RunOut | null => {
	const arch = archOf(fixture.root);
	const absFiles = collectFiles(fixture.root, SCOPE);
	const repoFiles = absFiles.map((abs) => path.relative(fixture.root, abs));
	openRun({ repoRoot: fixture.root, arch, absFiles });
	const out = runIndexed({ arch, repoFiles, absFiles, scope: SCOPE, option, dedupe: new Map() });
	endRun();

	return out;
};

// Findings are bags of plain data: their serialized form is the parity key.
const lines = (findings: readonly Finding[]): string[] => findings.map((finding) => JSON.stringify(finding)).sort();

const coldThenWarm = (fixture: Fixture): { cold: RunOut | null; warm: RunOut | null } => {
	const cold = scan(fixture, fixture.index);
	const warm = scan(fixture, fixture.index);

	return { cold, warm };
};

let made: Fixture[] = [];

afterEach(() => {
	for (const fixture of made) fs.rmSync(fixture.root, { recursive: true, force: true });
	made = [];
});

const fixture = (): Fixture => {
	const made1 = makeFixture();
	made.push(made1);

	return made1;
};

describe("a warm run over the stored records", () => {
	it("answers like the cold run and extracts nothing", () => {
		const one = fixture();
		const { cold, warm } = coldThenWarm(one);

		expect(cold?.stats.mode).toBe("cold");
		expect(cold?.stats.extracted).toBeGreaterThan(0);
		expect(warm?.stats).toMatchObject({ mode: "warm", stale: 0, zone: 0, extracted: 0, written: 0, bytes: 0 });
		expect(lines(warm?.findings ?? [])).toEqual(lines(cold?.findings ?? []));
		expect((cold?.findings ?? []).length).toBeGreaterThan(0);
	});

	it("recomputes an edited file and the files that depend on it", () => {
		const one = fixture();
		coldThenWarm(one);
		fs.writeFileSync(
			path.join(one.root, "src/theme.ts"),
			`export const theme = { colors: { status: { ok: "#00f" } } };\n`,
		);
		const warm = scan(one, one.index);

		expect(warm?.stats.mode).toBe("hybrid");
		expect(warm?.stats.extracted).toBeGreaterThanOrEqual(2);
		// The answer must be the one a run with no index gives for the same tree.
		const cold = scan(
			{ root: one.root, index: path.join(one.root, ".turbo/md-code/other.jsonl") },
			path.join(one.root, ".turbo/md-code/other.jsonl"),
		);
		expect(lines(warm?.findings ?? [])).toEqual(lines(cold?.findings ?? []));
	});

	it("picks up a new file and stops reporting a removed one", () => {
		const one = fixture();
		coldThenWarm(one);
		fs.writeFileSync(
			path.join(one.root, "src/extra.ts"),
			`import { theme } from "./theme";\n\nexport const extra = theme.colors;\n`,
		);
		const added = scan(one, one.index);
		const cold = scan(
			{ root: one.root, index: path.join(one.root, ".turbo/md-code/other.jsonl") },
			path.join(one.root, ".turbo/md-code/other.jsonl"),
		);

		expect(lines(added?.findings ?? [])).toEqual(lines(cold?.findings ?? []));

		fs.rmSync(path.join(one.root, "src/extra.ts"));
		const removed = scan(one, one.index);
		const cold2 = scan(
			{ root: one.root, index: path.join(one.root, ".turbo/md-code/third.jsonl") },
			path.join(one.root, ".turbo/md-code/third.jsonl"),
		);

		expect(lines(removed?.findings ?? [])).toEqual(lines(cold2?.findings ?? []));
	});
});

describe("an index this run may not use", () => {
	it("is not read and not written when the option is off", () => {
		const one = fixture();

		expect(scan(one, false)).toBeNull();
		expect(fs.existsSync(one.index)).toBe(false);
	});

	it("is refused whole when its header names another root", () => {
		const one = fixture();
		fs.mkdirSync(path.dirname(one.index), { recursive: true });
		const header = JSON.stringify({ v: 1, root: "/somewhere/else" });
		fs.writeFileSync(one.index, `${header}\n`);
		const before = fs.readFileSync(one.index, "utf8");

		expect(scan(one, one.index)).toBeNull();
		expect(fs.readFileSync(one.index, "utf8")).toBe(before);
	});

	it("is refused whole when a record is damaged, with one warning line", () => {
		const one = fixture();
		coldThenWarm(one);
		// A path this process has not opened yet: the shared handle cache keeps the
		// file it already read, so damaging THAT one would test the cache, not the
		// file on disk.
		const damaged = path.join(one.root, ".turbo/md-code/damaged.jsonl");
		const text = fs.readFileSync(one.index, "utf8");
		const [header, ...rest] = text.split("\n");
		fs.writeFileSync(
			damaged,
			`${header}\n{"p":"src/theme.ts","m":0,"s":0,"h":"","x":{"fa":{"v":1,broken\n${rest.join("\n")}`,
		);
		const warm = scan(one, damaged);

		expect(warm).not.toBeNull();
		expect(String(warm?.stats.warning)).toContain("reading cold");
		expect(warm?.stats.extracted).toBeGreaterThan(0);
		expect(warm?.stats.written).toBe(0);
	});
});
