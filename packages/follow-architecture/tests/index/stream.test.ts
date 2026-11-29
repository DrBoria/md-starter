import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { buildArchitecture } from "../../main";
import { collectFiles } from "../../utils/files";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "../../utils/pattern";
import { endRun, openRun } from "../../scan-run";
import { runIndexed, type RunOut } from "../../index-run";
import { CHUNK, keepFacts, openFactsIndex, recordAt, settle, type Light } from "../../fa-index";
import type { Arch } from "../../entities/architecture";
import type { Finding } from "../../entities/findings";

// A COLD RUN MUST NOT HOLD THE RECORDS IT WRITES. The record of a file is what
// makes a warm run cheap, but it is also ~130 kB of data per file: a run that
// stored the whole repo through one handle would keep exactly the memory it was
// meant to release, and a run that read every record to answer questions about
// other files would pay the same price on every start. So the two concerns live in
// two sections and the tests below pin the separation down:
//
//   * a warm run answers from the light section alone — the heavy one may be
//     garbage and the report must not change;
//   * the light section holds summaries and verdicts, never a record, and never the
//     file's pieces: those are the bulk of the index and only a config that names
//     a code entity ever needs them about another file;
//   * a run that stopped between the facts and the verdicts re-checks those files
//     without reading them again;
//   * both sections of a file that no longer exists are dropped, and an index
//     written by the previous schema (records only, no light section) reads as
//     stale.

const FILE_COUNT = 32;

const FILES: Record<string, string> = {};
for (let at = 0; at < FILE_COUNT; at += 1) {
	const link = at + 1 < FILE_COUNT ? `import { value${at + 1} } from "./f${at + 1}";\n\n` : "";
	FILES[`src/f${at}.ts`] = `${link}export const value${at} = ${at};\n`;
}
// A template the CSS grammar accepts and then rejects as a selector: the reading
// of this file produces a notice, which must travel in the light section.
FILES["src/query.ts"] = "export const markup = (): string => String.raw`div: 5 { color: red; }`;\n";

const RULES = [
	{
		id: "unused-export",
		infer: [{ references: { usedIn: { length: { equals: 0 } } } }],
		report: { code: "add", description: "`{name}` is never used" },
	},
];

const SCOPE = { exts: DEFAULT_EXTS, ignoreDirs: DEFAULT_IGNORE_DIRS, ignoreGlobs: DEFAULT_IGNORE_PATHS };

type Fixture = { root: string; index: string };

const makeFixture = (): Fixture => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-stream-"));
	for (const [rel, text] of Object.entries(FILES)) {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	}

	return { root, index: path.join(root, ".turbo/md-code/file-index.jsonl") };
};

const archOf = (root: string): Arch => {
	const arch = buildArchitecture({
		nodes: { root: { slug: "root", name: ".", children: ["**"] } },
		entities: [],
		rules: RULES,
	});
	arch.repoRoot = root;

	return arch;
};

const scan = (fixture: Fixture, option: string | boolean): RunOut | null => {
	const arch = archOf(fixture.root);
	const absFiles = collectFiles(fixture.root, SCOPE);
	const repoFiles = absFiles.map((abs) => path.relative(fixture.root, abs));
	openRun({ repoRoot: fixture.root, arch, absFiles });
	const out = runIndexed({ arch, repoFiles, absFiles, scope: SCOPE, option, dedupe: new Map() });
	endRun();

	return out;
};

const lines = (findings: readonly Finding[]): string[] => findings.map((finding) => JSON.stringify(finding)).sort();

// One stored line of the index as plain JSON: the header has no `p`, a record
// carries the path it describes and its sections under `x`.
type Line = { p?: string; d?: boolean; x?: { [key: string]: unknown } } & { [key: string]: unknown };

const linesOf = (file: string): Line[] =>
	fs
		.readFileSync(file, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Line);

const writeLines = (file: string, lines1: Line[]): void => {
	fs.writeFileSync(file, `${lines1.map((line) => JSON.stringify(line)).join("\n")}\n`);
};

const recordsOf = (file: string): Line[] => linesOf(file).filter((line) => typeof line.p === "string");

const sectionOf = (line: Line, name: string): { [key: string]: unknown } | undefined => {
	const value = line.x?.[name];

	return typeof value === "object" && value !== null ? (value as { [key: string]: unknown }) : undefined;
};

const factsOf = (line: Line, name: string): unknown => sectionOf(line, name)?.facts;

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

describe("a run that streams its records", () => {
	it("answers a warm run from the light section alone: the heavy one may be garbage", () => {
		const one = fixture();
		const cold = scan(one, one.index);
		expect((cold?.findings ?? []).length).toBeGreaterThan(FILE_COUNT);
		// Every record replaced by one that answers for nothing: if the warm run
		// decoded a record at all, the findings below would change.
		writeLines(
			one.index,
			linesOf(one.index).map((line) =>
				typeof line.p !== "string" || line.x === undefined
					? line
					: {
							...line,
							x: {
								...line.x,
								fa: {
									v: (sectionOf(line, "fa")?.v as number) ?? 5,
									tool: sectionOf(line, "fa")?.tool,
									facts: { rel: "src/wrong.ts", hash: "0", deps: [], facts: {}, candidates: [], objects: [], notices: [] },
								},
							},
						},
			),
		);
		const warm = scan(one, one.index);

		expect(warm?.stats).toMatchObject({ mode: "warm", stale: 0, zone: 0, extracted: 0, written: 0 });
		expect(lines(warm?.findings ?? [])).toEqual(lines(cold?.findings ?? []));
	});

	it("stores no record in the light section, only the summary and the verdicts", () => {
		const one = fixture();
		const cold = scan(one, one.index);
		const records = recordsOf(one.index);

		expect(records.length).toBeGreaterThan(FILE_COUNT);
		let heavy = 0;
		let light = 0;
		for (const line of records) {
			const stored = factsOf(line, "fa-out") as { [key: string]: unknown } | undefined;
			expect(stored).toBeDefined();
			expect(Object.keys(stored ?? {}).sort()).toEqual(["findings", "notices", "summary"]);
			expect(Object.keys((stored?.summary ?? {}) as object).sort()).toEqual(["deps", "entities", "objects"]);
			expect((stored?.summary as { [key: string]: unknown }).facts).toBeUndefined();
			// The pieces are stored once, in their own section, and the record no
			// longer carries a second copy of them.
			const record = factsOf(line, "fa") as { candidates?: unknown[] } | undefined;
			expect(record?.candidates).toEqual([]);
			expect(Array.isArray(factsOf(line, "fa-peers"))).toBe(true);
			heavy += JSON.stringify(line.x?.fa ?? {}).length + JSON.stringify(line.x?.["fa-peers"] ?? {}).length;
			light += JSON.stringify(line.x?.["fa-out"] ?? {}).length;
		}
		// A summary is a fraction of what the file stores, not a copy of it.
		expect(light / heavy).toBeLessThan(0.25);
		expect((cold?.findings ?? []).length).toBeGreaterThan(0);
	});

	it("never decodes the pieces of a file whose verdicts already answer for it", () => {
		const one = fixture();
		const cold = scan(one, one.index);
		// A config that never names a code entity (`$entity` / an `entity` key) never
		// asks the `entity` scope: the pieces of every file may then be garbage.
		writeLines(
			one.index,
			linesOf(one.index).map((line) =>
				typeof line.p !== "string" || line.x === undefined
					? line
					: { ...line, x: { ...line.x, "fa-peers": { v: 1, tool: sectionOf(line, "fa-peers")?.tool, facts: [] } } },
			),
		);
		const warm = scan(one, one.index);

		expect(warm?.stats).toMatchObject({ mode: "warm", stale: 0, zone: 0, extracted: 0, written: 0 });
		expect(lines(warm?.findings ?? [])).toEqual(lines(cold?.findings ?? []));
	});

	it("re-checks the files an interrupted run left without verdicts, without reading them again", () => {
		const one = fixture();
		const cold = scan(one, one.index);
		// The facts landed, the verdicts did not: what a run that stopped between the
		// two phases leaves behind.
		const lost = new Set(
			recordsOf(one.index)
				.slice(0, 10)
				.map((line) => String(line.p)),
		);
		writeLines(
			one.index,
			linesOf(one.index).map((line) => {
				const stored = factsOf(line, "fa-out") as { [key: string]: unknown } | undefined;
				if (typeof line.p !== "string" || stored === undefined || !lost.has(line.p)) return line;
				const section = sectionOf(line, "fa-out") ?? {};

				return { ...line, x: { ...line.x, "fa-out": { ...section, facts: { ...stored, findings: null } } } };
			}),
		);
		const warm = scan(one, one.index);

		// Nothing is read again — the facts of those files were still fresh — but
		// their verdicts are recomputed and stored.
		expect(warm?.stats).toMatchObject({ extracted: 0, zone: 0, written: 10 });
		expect(lines(warm?.findings ?? [])).toEqual(lines(cold?.findings ?? []));
	});

	// The checker's answers are statements about EVERY file: the run asks them on one
	// project over the whole repo, and the checks then read a number. A second parse
	// of the repo in the checks would be paid for nothing.
	it("asks the checker on one whole-repo project and builds none in the checks", () => {
		const one = fixture();
		const out = scan(one, one.index);

		expect(out?.stats.projectsOpened).toBe(1);
		expect(out?.stats.checksProjects).toBe(0);
		expect(out?.stats.usageNames).toBeGreaterThan(0);
	});

	// A name is used or not because of OTHER files. A use added next door must
	// recompute the answer for the file that declares it — otherwise the zone is
	// not a zone, and a warm run keeps a finding the tree no longer supports.
	it("recomputes a name's answer when another file starts using it", () => {
		const one = fixture();
		const says = (findings: readonly Finding[], rel: string): number =>
			findings.filter((finding) => String(finding.file).endsWith(rel) && String(finding.dedupeKey).includes("unused-export")).length;
		const cold = scan(one, one.index)?.findings ?? [];
		// `value0` is exported by `src/f0.ts` and imported by nobody.
		expect(says(cold, "src/f0.ts")).toBe(1);
		// A use appears in ANOTHER file, and that file now depends on `src/f0.ts`, so
		// the answer for `src/f0.ts` has to be asked again.
		fs.writeFileSync(path.join(one.root, "src/f31.ts"), 'import { value0 } from "./f0";\n\nexport const value31 = value0;\n');
		const warm = scan(one, one.index)?.findings ?? [];

		expect(says(warm, "src/f0.ts")).toBe(0);
	});

	it("drops every section of a file that no longer exists", () => {
		const one = fixture();
		scan(one, one.index);
		fs.rmSync(path.join(one.root, "src/f0.ts"));
		const after = scan(one, one.index);
		const gone = recordsOf(one.index).filter((line) => line.p === "src/f0.ts");

		// Four stored values, one file: the record, the pieces, the verdicts and the
		// checker's answers the usage pass stored for it.
		expect(after?.stats.pruned).toBe(4);
		expect(gone).toHaveLength(1);
		expect(gone[0].d).toBe(true);
		expect(gone[0].x?.fa).toBeUndefined();
		expect(gone[0].x?.["fa-peers"]).toBeUndefined();
		expect(gone[0].x?.["fa-out"]).toBeUndefined();
		expect(gone[0].x?.["fa-usage"]).toBeUndefined();
	});

	it("reads an index written by the previous schema as stale", () => {
		const one = fixture();
		const cold = scan(one, one.index);
		// Records only: the shape a `fa` v4 index has, with no light section at all.
		writeLines(
			one.index,
			linesOf(one.index).map((line) => {
				if (typeof line.p !== "string" || line.x === undefined) return line;
				const { ["fa-out"]: _dropped, ...rest } = line.x;

				return { ...line, x: rest };
			}),
		);
		const again = scan(one, one.index);

		expect(again?.stats.extracted).toBe(recordsOf(one.index).length);
		expect(lines(again?.findings ?? [])).toEqual(lines(cold?.findings ?? []));
	});
	it("holds no more than one chunk of records, and none at all after the extraction", () => {
		const one = fixture();
		scan(one, one.index);
		const index = openFactsIndex({ root: one.root, option: one.index, arch: archOf(one.root), scope: SCOPE });
		expect(index).not.toBeNull();
		if (index === null) return;
		// A real record, of the smallest file: what the streaming path hands the
		// store, one file at a time.
		const record = recordAt(index, path.join(one.root, "src/f31.ts"));
		expect(record).not.toBeNull();
		if (record === null) return;
		const light: Light = { findings: null, notices: [], summary: { entities: [], objects: [], deps: [] } };
		let most = 0;
		for (let at = 0; at < CHUNK + 20; at += 1) {
			keepFacts(index, path.join(one.root, `src/held${at}.ts`), record, light);
			most = Math.max(most, index.pending.length, index.peers.length, index.out.length);
		}
		// The buffers are bounded by the chunk size: a store that kept every record
		// until the end would hold the whole repository here.
		expect(most).toBeLessThanOrEqual(CHUNK);
		settle(index);
		expect(index.pending.length + index.peers.length + index.out.length).toBe(0);
	});
});
