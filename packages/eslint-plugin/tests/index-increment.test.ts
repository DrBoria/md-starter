// The index increment: a new file is indexed and matched, an edited file is
// re-normalized alone and its pair re-decided, a match-version change drops the
// old L3 generation, and a no-op run is a CACHE_HIT with unchanged table counts.

import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";
import type { Linter, Rule } from "eslint";
import { afterAll, describe, expect, it } from "vitest";

const requireFromTest = createRequire(import.meta.url);
const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRATCH_DIR = path.join(PACKAGE_DIR, ".scratch", "index-increment");
const RULE_ID = "md/utils-uniqueness";

afterAll(() => {
	rmSync(SCRATCH_DIR, { recursive: true, force: true });
});

/** One emitted diagnostic as the test reads it. */
interface LintFinding {
	readonly file: string;
	readonly message: string;
}

/** A fresh core rule module per run: the session registry is process-wide. */
const freshRule = (): Rule.RuleModule => {
	const sessionFile = requireFromTest.resolve("@md-code/eslint-plugin/rule/session");
	const createRuleFile = requireFromTest.resolve("@md-code/eslint-plugin/rule/create-saga-rule");
	delete requireFromTest.cache[sessionFile];
	delete requireFromTest.cache[createRuleFile];
	const { createSagaRule } = requireFromTest(createRuleFile) as {
		readonly createSagaRule: (plugin: unknown) => Rule.RuleModule;
	};
	const { uuPlugin } = requireFromTest("@md-code/utils-uniqueness") as { readonly uuPlugin: unknown };

	return createSagaRule(uuPlugin);
};

const freshRunDir = (name: string): string => {
	const dir = path.join(SCRATCH_DIR, name);
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(dir, { recursive: true });

	return dir;
};

const writeSource = (dir: string, name: string, text: string): string => {
	const file = path.join(dir, name);
	writeFileSync(file, text, "utf8");

	return file;
};

const escapeRegExpSource = (parameter: string): string =>
	[
		`function escapeRegExp(${parameter}: string): string {`,
		"  return " + parameter + '.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&");',
		"}",
		"",
	].join("\n");

const clampValueSource = (limit: string): string =>
	["function clampValue(value: number): number {", `  const bound = ${limit};`, "  return Math.min(Math.max(value, 0), bound);", "}", ""].join("\n");

const lintFolder = async (runDir: string, ruleOptions: Readonly<Record<string, unknown>> = {}): Promise<readonly LintFinding[]> => {
	const rule = freshRule();
	const parser = requireFromTest("@typescript-eslint/parser") as Linter.Parser;
	const eslint = new ESLint({
		cwd: runDir,
		overrideConfigFile: true,
		overrideConfig: [
			{
				files: ["**/*.ts"],
				languageOptions: {
					parser,
					ecmaVersion: 2022,
					sourceType: "module",
				},
				plugins: { md: { rules: { "utils-uniqueness": rule } } },
				settings: {
					memory: { budgetMb: 1024, batchSize: 200 },
					concurrency: { normalizeWorkers: 1, matchWorkers: 1, rescheduleEvery: 20 },
				},
				rules: { [RULE_ID]: ["error", { reportHtmlPath: "report.html", ...ruleOptions }] },
			},
		],
	});
	const results = await eslint.lintFiles(["."]);
	const findings: LintFinding[] = [];
	for (const result of results) {
		for (const message of result.messages) {
			if (message.ruleId !== RULE_ID) continue;
			findings.push({ file: path.basename(result.filePath), message: message.message });
		}
	}

	return findings.sort((left, right) => left.file.localeCompare(right.file) || left.message.localeCompare(right.message));
};

const dbPathOf = (runDir: string): string => path.join(runDir, "node_modules", ".cache", "md-code", "index.sqlite");

const dbQuery = <T>(runDir: string, sql: string, ...params: (string | number)[]): T[] => {
	const db = new DatabaseSync(dbPathOf(runDir));
	try {
		return db.prepare(sql).all(...params) as T[];
	} finally {
		db.close();
	}
};

const dbFileId = (runDir: string, fileName: string): number => {
	const rows = dbQuery<{ readonly file_id: number }>(
		runDir,
		"SELECT file_id FROM files WHERE canonical_key = ? OR canonical_key LIKE ?",
		fileName,
		`%/${fileName}`,
	);
	expect(rows, `one files row for ${fileName}`).toHaveLength(1);

	return rows[0]!.file_id;
};

const dbNamespaceId = (runDir: string): number => {
	const rows = dbQuery<{ readonly namespace_id: number }>(runDir, "SELECT namespace_id FROM namespaces WHERE name = ?", "uu");
	expect(rows).toHaveLength(1);

	return rows[0]!.namespace_id;
};

const dbRecordIdsOfFile = (runDir: string, fileId: number): readonly number[] =>
	dbQuery<{ readonly record_id: number }>(
		runDir,
		"SELECT record_id FROM records WHERE namespace_id = ? AND file_id = ? ORDER BY record_id",
		dbNamespaceId(runDir),
		fileId,
	).map((row) => row.record_id);

const dbVerdictScore = (runDir: string, name: string): number | null => {
	const rows = dbQuery<{ readonly score: number }>(
		runDir,
		`SELECT vc.score AS score
		 FROM verdicts_cache vc
		 JOIN records ra ON ra.record_id = vc.record_a
		 JOIN records rb ON rb.record_id = vc.record_b
		 WHERE vc.namespace_id = ?
		   AND ra.namespace_id = vc.namespace_id AND rb.namespace_id = vc.namespace_id
		   AND ra.name = ? AND rb.name = ?
		   AND ra.file_id <> rb.file_id`,
		dbNamespaceId(runDir),
		name,
		name,
	);

	return rows.length === 0 ? null : (rows[0]?.score ?? null);
};

describe("index increment", () => {
	it("ADD: indexes a new file and reports its pair without rewriting the untouched files", async () => {
		const runDir = freshRunDir("add");
		writeSource(runDir, "a.ts", escapeRegExpSource("string"));
		writeSource(runDir, "b.ts", escapeRegExpSource("value"));

		const first = await lintFolder(runDir);
		expect(first, "the initial pair is reported").toHaveLength(1);
		const before = {
			files: dbQuery<{ readonly count: number }>(runDir, "SELECT COUNT(*) AS count FROM files")[0]!.count,
			aRecords: dbRecordIdsOfFile(runDir, dbFileId(runDir, "a.ts")),
			bRecords: dbRecordIdsOfFile(runDir, dbFileId(runDir, "b.ts")),
		};

		writeSource(runDir, "c.ts", escapeRegExpSource("string"));
		const second = await lintFolder(runDir);

		const after = {
			files: dbQuery<{ readonly count: number }>(runDir, "SELECT COUNT(*) AS count FROM files")[0]!.count,
			aRecords: dbRecordIdsOfFile(runDir, dbFileId(runDir, "a.ts")),
			bRecords: dbRecordIdsOfFile(runDir, dbFileId(runDir, "b.ts")),
		};
		expect(after.files, "files grew by the new file").toBe(before.files + 1);
		expect(after.aRecords, "a.ts records are untouched").toEqual(before.aRecords);
		expect(after.bRecords, "b.ts records are untouched").toEqual(before.bRecords);

		// The new pair is reported: the finding message names the new file.
		expect(second.length, "the finding is reported").toBeGreaterThan(0);
		expect(second.some((finding) => finding.message.includes("c.ts")), "the finding names c.ts").toBe(true);
		const cFileId = dbFileId(runDir, "c.ts");
		const newPairVerdicts = dbQuery<{ readonly count: number }>(
			runDir,
			`SELECT COUNT(*) AS count FROM verdicts_cache
			 WHERE namespace_id = ? AND tier = 1
			   AND (record_a IN (SELECT record_id FROM records WHERE file_id = ?)
			     OR record_b IN (SELECT record_id FROM records WHERE file_id = ?))`,
			dbNamespaceId(runDir),
			cFileId,
			cFileId,
		)[0]!.count;
		expect(newPairVerdicts, "a duplicate verdict touches the new file").toBeGreaterThan(0);
	});

	it("EDIT: rewrites only the edited file and re-decides only its pair", async () => {
		const runDir = freshRunDir("edit");
		writeSource(runDir, "a.ts", `${escapeRegExpSource("string")}\n${clampValueSource("10")}`);
		const bFile = writeSource(runDir, "b.ts", escapeRegExpSource("string"));
		writeSource(runDir, "c.ts", clampValueSource("10"));

		const first = await lintFolder(runDir);
		expect(first, "both pairs are reported").toHaveLength(2);
		const namespaceId = dbNamespaceId(runDir);
		const aFileId = dbFileId(runDir, "a.ts");
		const cFileId = dbFileId(runDir, "c.ts");
		const bOldRecordIds = dbRecordIdsOfFile(runDir, dbFileId(runDir, "b.ts"));
		const before = {
			aRecords: dbRecordIdsOfFile(runDir, aFileId),
			cRecords: dbRecordIdsOfFile(runDir, cFileId),
			escapeScore: dbVerdictScore(runDir, "escapeRegExp"),
			clampScore: dbVerdictScore(runDir, "clampValue"),
		};
		expect(before.escapeScore, "the initial escapeRegExp pair has a verdict").not.toBeNull();
		expect(before.clampScore, "the initial clampValue pair has a verdict").not.toBeNull();

		writeFileSync(bFile, escapeRegExpSource("value"), "utf8");
		const bumped = new Date(Date.now() + 5000);
		utimesSync(bFile, bumped, bumped);

		const second = await lintFolder(runDir);
		expect(second, "both pairs are still reported").toHaveLength(2);
		const bNewRecordIds = dbRecordIdsOfFile(runDir, dbFileId(runDir, "b.ts"));
		expect(bNewRecordIds, "b.ts records were rewritten").not.toEqual(bOldRecordIds);

		expect(dbRecordIdsOfFile(runDir, aFileId), "a.ts records are untouched").toEqual(before.aRecords);
		expect(dbRecordIdsOfFile(runDir, cFileId), "c.ts records are untouched").toEqual(before.cRecords);

		const escapeScore = dbVerdictScore(runDir, "escapeRegExp");
		const clampScore = dbVerdictScore(runDir, "clampValue");
		expect(escapeScore, "the edited pair is re-decided").not.toBeNull();
		expect(escapeScore!, "the edited pair's score reflects the edit").toBeLessThan(before.escapeScore!);
		expect(clampScore, "the untouched pair keeps its score").toBe(before.clampScore);

		const staleVerdicts = dbQuery<{ readonly count: number }>(
			runDir,
			"SELECT COUNT(*) AS count FROM verdicts_cache WHERE namespace_id = ? AND (record_a = ? OR record_b = ?)",
			namespaceId,
			bOldRecordIds[0] ?? -1,
			bOldRecordIds[0] ?? -1,
		)[0]!.count;
		expect(staleVerdicts, "the old record's verdict rows are gone").toBe(0);
	});

	it("VERSION: removes the old L3 generation and recomputes the findings", async () => {
		const runDir = freshRunDir("version");
		writeSource(runDir, "a.ts", escapeRegExpSource("string"));
		writeSource(runDir, "b.ts", escapeRegExpSource("value"));

		const first = await lintFolder(runDir);
		expect(first, "the pair is reported on the first version").toHaveLength(1);
		const namespaceId = dbNamespaceId(runDir);
		const hashOf = (): readonly string[] =>
			dbQuery<{ readonly hash: string }>(
				runDir,
				"SELECT DISTINCT hex(l3_match_hash) AS hash FROM match_cache WHERE namespace_id = ?",
				namespaceId,
			).map((row) => row.hash);
		const beforeHashes = hashOf();
		expect(beforeHashes, "one L3 generation before the bump").toHaveLength(1);
		const beforeRows = dbQuery<{ readonly count: number }>(
			runDir,
			"SELECT COUNT(*) AS count FROM match_cache WHERE namespace_id = ?",
			namespaceId,
		)[0]!.count;
		expect(beforeRows).toBeGreaterThan(0);

		const second = await lintFolder(runDir, { matchVersion: 4 });
		expect(second, "the findings are recomputed under the new version").toHaveLength(1);

		const afterHashes = hashOf();
		expect(afterHashes, "exactly one L3 generation remains").toHaveLength(1);
		expect(afterHashes[0], "the old generation is gone").not.toBe(beforeHashes[0]);
		const layerRows = dbQuery<{ readonly hash: string }>(
			runDir,
			"SELECT hex(l3_match_hash) AS hash FROM layer_versions WHERE namespace_id = ?",
			namespaceId,
		);
		expect(layerRows[0]?.hash, "layer_versions names the new generation").toBe(afterHashes[0]);
		const afterRows = dbQuery<{ readonly count: number }>(
			runDir,
			"SELECT COUNT(*) AS count FROM match_cache WHERE namespace_id = ? AND hex(l3_match_hash) = ?",
			namespaceId,
			afterHashes[0] ?? "",
		)[0]!.count;
		expect(afterRows, "matches exist under the new generation").toBeGreaterThan(0);
	});

	it("NO-OP: a second unchanged run is a CACHE_HIT with identical counts", async () => {
		const runDir = freshRunDir("noop");
		writeSource(runDir, "a.ts", escapeRegExpSource("string"));
		writeSource(runDir, "b.ts", escapeRegExpSource("value"));

		const first = await lintFolder(runDir);
		expect(first, "the pair is reported on the first run").toHaveLength(1);
		const countsOf = (): Readonly<Record<string, number>> => {
			const table = (name: string): number =>
				dbQuery<{ readonly count: number }>(runDir, `SELECT COUNT(*) AS count FROM ${name}`)[0]!.count;

			return {
				files: table("files"),
				records: table("records"),
				match_cache: table("match_cache"),
				verdicts_cache: table("verdicts_cache"),
			};
		};
		const before = countsOf();

		const second = await lintFolder(runDir);
		expect(second, "the cached finding is still reported").toHaveLength(1);
		expect(countsOf(), "the CACHE_HIT writes nothing").toEqual(before);
		expect(existsSync(path.join(runDir, "report.html")), "the report is written").toBe(true);
		expect(readFileSync(path.join(runDir, "report.html"), "utf8")).toContain('id="utils-data"');
	});
});
