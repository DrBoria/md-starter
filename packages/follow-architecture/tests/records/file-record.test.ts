import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildArchitecture } from "../../main";
import { createTsProject } from "../../entities/ast";
import { checkFile } from "../../pipeline";
import { checkLive, checkRecord, extractFileFacts, type FileRecord, type Parts } from "../../facts-record";
import { collectFacts } from "../../pipeline-facts";
import { materialiseResolution } from "../../css/index";
import { endRun, openRun } from "../../scan-run";
import type { Candidate } from "../../entities/facts";
import type { Finding } from "../../entities/findings";

// A file's facts are a RECORD: plain data, no AST node, no SourceFile, no
// Project, no closure. Two things follow, and both are checked here:
//   • the record survives a JSON round-trip and answers the same;
//   • the checks that genuinely need the project (a CSS template's resolution,
//     the object literals a rule resolves against) are the only ones that ask
//     for it — everything else is answered from the data alone.

const FILES = {
	"src/theme.ts": `export const theme = { colors: { status: { ok: "#0f0" } } };\n`,
	"src/box.tsx": `import styled from "styled-components";\n\nexport const Box = styled.div\`\n  color: var(--missing);\n\`;\n`,
	"src/alone.ts": `export const aloneHelper = (): number => 1;\n`,
	"src/consumer.ts": `import { theme } from "./theme";\n\nexport const colors = theme.colors;\n`,
	// One declaration of every kind the checker can be asked about, in one file.
	"src/kinds.ts": `export class Widget {\n\tmethod(): number {\n\t\treturn 1;\n\t}\n\tfield = 2;\n}\nexport type Shape = { a: number };\nexport enum Color {\n\tRed,\n}\nexport function makeIt(): number {\n\treturn 1;\n}\nexport const table = { a: 1 };\nexport interface Cfg {\n\tb: number;\n}\nexport const label = "x";\n`,
};

// `theme` is recognised by name (the value entity resolution resolves against);
// the rules ask two different questions: one reads a CSS `resolution` fact (the
// project's business), the other reads `references` (a checker answer that is
// DATA once it has been asked for).
const ENTITYS = [{ slug: "theme", infer: [{ name: { equals: "theme" } }] }];

const RULES = [
	{
		id: "proper-values",
		when: { entity: { theme: { length: { gt: 0 } } } },
		infer: [
			{
				framework: {
					css: {
						templates: { any: { declarations: { any: { resolution: { resolvedValues: { length: { gte: 0 } } } } } } },
					},
				},
			},
		],
		report: { code: "rewrite", description: "`{prop}` resolves to a reading" },
	},
	{
		id: "unused-export",
		infer: [{ references: { usedIn: { length: { equals: 0 } } } }],
		report: { code: "add", description: "`{name}` is never used" },
	},
];

// The checks answer in three layers (the ones a stored record keeps apart); the
// rule ids a test asks about live in all three.
const flat = (parts: Parts): Finding[] => [...parts.before, ...parts.nodes, ...parts.after];

const rulesOf = (findings: readonly { dedupeKey?: string | null }[]): string[] =>
	findings.map((finding) => String(finding.dedupeKey ?? "").split(":")[1]).filter(Boolean);

describe("a file's facts as a record", () => {
	let root: string;
	let arch: ReturnType<typeof buildArchitecture>;
	let project: ReturnType<typeof createTsProject>;
	let repoFiles: string[];

	const abs = (rel: string): string => path.join(root, rel);

	beforeAll(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-record-"));
		for (const [rel, text] of Object.entries(FILES)) {
			fs.mkdirSync(path.dirname(abs(rel)), { recursive: true });
			fs.writeFileSync(abs(rel), text);
		}
		arch = buildArchitecture({
			nodes: { root: { slug: "root", name: ".", children: ["**"] } },
			entities: ENTITYS,
			rules: RULES,
		});
		arch.repoRoot = root;
		repoFiles = Object.keys(FILES).sort();
		project = createTsProject({ repoRoot: root, files: repoFiles.map(abs) });
		openRun({ repoRoot: root, arch, absFiles: repoFiles.map(abs) });
	});

	afterAll(() => {
		endRun();
		fs.rmSync(root, { recursive: true, force: true });
	});

	const recordOf = (rel: string): FileRecord => extractFileFacts(abs(rel), { arch, project, repoFiles });

	const roundTrip = (record: FileRecord): FileRecord => JSON.parse(JSON.stringify(record)) as FileRecord;

	it("is data: a JSON round-trip gives the same record", () => {
		const record = recordOf("src/box.tsx");

		expect(roundTrip(record)).toEqual(record);
		expect(record.candidates.length).toBeGreaterThan(0);
		// The one thing a candidate must NOT carry: a way back into the file it came
		// from. `c.file` is re-attached when the checks run, from the record itself.
		expect(record.candidates.some((candidate) => "file" in candidate)).toBe(false);
		expect(record.hash).toMatch(/^[0-9a-f]{64}$/);
	});

	// The record is DATA all the way down. A node or a closure would pass a JSON
	// round-trip only by luck (a function is dropped, a node is not) — so the
	// object graph itself is walked: no function, and no object that could hand the
	// syntax back.
	it("is plain data all the way down: no function, no node", () => {
		const crimes: string[] = [];
		const seen = new Set<object>();

		const walk = (value: any, at: string): void => {
			if (typeof value === "function") {
				crimes.push(`${at} is a function`);

				return;
			}
			if (value === null || typeof value !== "object" || seen.has(value)) return;
			seen.add(value);
			for (const key of ["getKind", "compilerNode", "getStart", "getSourceFile"]) {
				if (key in value) crimes.push(`${at}.${key} is a node`);
			}
			for (const [key, child] of Object.entries(value)) walk(child, `${at}.${key}`);
		};

		walk(recordOf("src/box.tsx"), "record");
		expect(crimes).toEqual([]);
	});

	// A record that also registered the CSS capability would keep the SourceFile
	// alive through one string of JSON — the whole project with it. So the reading
	// registers nothing, and materialising a template the record carries is a
	// no-op until a check restored it by position.
	it("registers no CSS capability when reading for a record", () => {
		const record = recordOf("src/box.tsx");
		const template = record.candidates.flatMap((candidate) => candidate.framework?.css?.templates ?? [])[0];
		const keys = (): string[] =>
			(template.declarations ?? []).map((decl) => Object.getOwnPropertyNames(decl).join(","));
		const before = keys();

		materialiseResolution(template, []);
		expect(keys()).toEqual(before);
	});

	it("carries the file's in-repo dependencies", () => {
		expect(recordOf("src/consumer.ts").deps).toEqual(["src/theme.ts"]);
		// A library import resolves to nothing: it cannot change between two runs.
		expect(recordOf("src/box.tsx").deps).toEqual([]);
	});

	it("answers the same findings from the round-tripped record as from the file", () => {
		for (const rel of ["src/box.tsx", "src/theme.ts", "src/alone.ts", "src/consumer.ts"]) {
			const fromFile = checkFile(abs(rel), arch, project, repoFiles, new Map());
			// The file's syntax is handed in, as the run's one-file path does: that is
			// where the checker's answers are asked when the index has none stored.
			const sf = project.getSourceFile(abs(rel)) ?? null;
			const fromRecord = flat(
				checkRecord(roundTrip(recordOf(rel)), { arch, project, repoFiles, dedupe: new Map(), sf }),
			);

			expect(fromRecord).toEqual(fromFile);
		}
	});

	// The reference path (`FA_CHECKS=live`) runs the same checks on the facts as
	// they were collected, with no record in between: the two must agree.
	it("agrees with the live reference path", () => {
		for (const rel of ["src/box.tsx", "src/theme.ts", "src/alone.ts"]) {
			const live = flat(checkLive(abs(rel), { arch, project, repoFiles, dedupe: new Map() }));
			const recorded = checkFile(abs(rel), arch, project, repoFiles, new Map());

			expect(recorded).toEqual(live);
		}
	});

	// The checker's answers are statements about EVERY file, so they are asked in
	// the checks, on the project that holds the whole repo — never in the
	// extraction, which reads a chunk of it. The record carries the declaration's
	// position instead, and the answer is found again by it.
	it("fills the checker's `references` answer in the checks, for every published name", () => {
		const record = roundTrip(recordOf("src/alone.ts"));
		const before = record.candidates.find((candidate) => candidate.name === "aloneHelper");

		// The extraction asked nothing: an answer about every file cannot come from
		// a project that holds one chunk.
		expect(before?.references ?? null).toBeNull();

		const findings = flat(
			checkRecord(record, {
				arch,
				project,
				repoFiles,
				dedupe: new Map(),
				sf: project.getSourceFile(abs("src/alone.ts")) ?? null,
			}),
		);
		const helper = record.candidates.find((candidate) => candidate.name === "aloneHelper");

		expect(helper?.references).toEqual(expect.objectContaining({ total: 0 }));
		expect(rulesOf(findings)).toContain("unused-export");
	});

	// The position is the link back to the syntax: the checks find the declaration
	// again by it and ask the checker there. Every kind of declaration must come
	// back, with exactly the answer the extraction path would have given.
	it("finds every kind of declaration again by its position", () => {
		const live = collectFacts(abs("src/kinds.ts"), arch, project, repoFiles, true, false).candidates;
		const record = roundTrip(recordOf("src/kinds.ts"));
		flat(
			checkRecord(record, {
				arch,
				project,
				repoFiles,
				dedupe: new Map(),
				sf: project.getSourceFile(abs("src/kinds.ts")) ?? null,
			}),
		);

		const key = (candidate: Candidate): string =>
			`${String(candidate.name)}@${String(candidate.at)}:${String(candidate.len)}`;
		const answers = new Map(
			record.candidates
				.filter((candidate) => candidate.at !== undefined)
				.map((candidate) => [key(candidate), candidate.references ?? null]),
		);
		const asked = live.filter((candidate) => candidate.name != null && candidate.at !== undefined);

		expect(asked.map((candidate) => candidate.kind?.own?.is)).toEqual(
			expect.arrayContaining([
				"ClassDeclaration",
				"MethodDeclaration",
				"TypeAliasDeclaration",
				"EnumDeclaration",
				"FunctionDeclaration",
				"VariableDeclaration",
				"InterfaceDeclaration",
			]),
		);
		for (const candidate of asked) {
			expect(answers.has(key(candidate))).toBe(true);
			expect(answers.get(key(candidate))).toEqual(candidate.references ?? null);
		}
	});

	// The one rule family that needs the PROJECT: a template's `resolution` reads
	// the expressions the template quoted, and the objects come from the index's
	// positions. Without the project the fact is simply not there.
	it("resolves a CSS template only when the project is given", () => {
		const record = roundTrip(recordOf("src/box.tsx"));

		const withProject = flat(checkRecord(record, { arch, project, repoFiles, dedupe: new Map() }));
		expect(rulesOf(withProject)).toContain("proper-values");

		const withoutProject = flat(
			checkRecord(roundTrip(recordOf("src/box.tsx")), {
				arch,
				project: null,
				repoFiles,
				dedupe: new Map(),
			}),
		);
		expect(rulesOf(withoutProject)).not.toContain("proper-values");
	});
});
