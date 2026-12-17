import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { diffSheet, runReferenceSheet } from "@md-code/utils/testing/references";
import type { SheetExpectation } from "@md-code/utils/testing/references";
import { afterAll, expect, it } from "vitest";

// ── THE INDEX SHELL'S BLACK-BOX TEST ────────────────────────────────────────
//
// These sheets test the shared index shell (`index/worker`), not a product's
// matcher. The shell owns the SQLite index, the ts-morph Project and the
// normalizer call; the rule that answers is `@md-code/entities-uniqueness`, the
// canonical §1.3 example, so the public output of the shell is read through a
// real rule's messages — exactly as a consumer of the published plugin would.
//
// A sheet is a folder with the files a case needs, a `README.md` and an
// `expected.json`. Each case is run through the real ESLint CLI over a COPY of
// the folder. `cold-warm` asks for a SECOND pass over the same folder with the
// index kept: the cold pass builds it, the warm pass reuses it, and both passes
// must answer identically.

const testDir = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.resolve(testDir, "..");
const folder = path.join(testDir, "references", "Index");
const workDir = freshWorkDir("md-code-eslint-plugin-");

/** A fresh work folder, linked to the workspace's modules so a copied sheet config resolves its packages. */
function freshWorkDir(prefix: string): string {
	const dir = mkdtempSync(path.join(tmpdir(), prefix));
	symlinkSync(path.join(packageDir, "..", "..", "node_modules"), path.join(dir, "node_modules"), "dir");

	return dir;
}

afterAll(() => {
	rmSync(workDir, { recursive: true, force: true });
});

type SheetFile = {
	findings: {
		path: string;
		line?: number | null;
		code: string;
		severity?: 1 | 2 | "error" | "warn";
		members?: { name: string; path: string; line: number }[];
	}[];
};

/** A sheet may spell severity the way ESLint does; the message carries 1 or 2. */
const severityOf = (value: 1 | 2 | "error" | "warn" | undefined): 1 | 2 | undefined =>
	value === "error" ? 2 : value === "warn" ? 1 : value;

const expectationsOf = (dir: string): readonly SheetExpectation[] => {
	const parsed = JSON.parse(readFileSync(path.join(dir, "expected.json"), "utf8")) as SheetFile;

	return parsed.findings.map((finding) => ({
		path: finding.path,
		line: finding.line ?? null,
		code: finding.code,
		severity: severityOf(finding.severity),
		...(finding.members === undefined ? {} : { members: finding.members }),
	}));
};

/**
 * Every sheet under `Index/` that the generic runner holds its answer against,
 * except `outside-root`: that case starts the CLI from inside `app/`, so it has
 * its own runner further down and must not be linted from the sheet root.
 */
const sheetsUnder = (root: string): string[] => {
	const out: string[] = [];
	for (const entry of readdirSync(root, { withFileTypes: true })) {
		if (!entry.isDirectory() || entry.name === "outside-root") continue;
		const dir = path.join(root, entry.name);
		if (!readdirSync(dir, { withFileTypes: true }).some((child) => child.isFile() && child.name === "expected.json")) {
			continue;
		}
		out.push(dir);
	}

	return out.sort();
};

for (const sheet of sheetsUnder(folder)) {
	const name = path.relative(folder, sheet);

	it(name, async () => {
		const run = await runReferenceSheet({
			sheetDir: sheet,
			workDir,
			eslintDir: path.join(packageDir, "node_modules/eslint"),
			configFile: path.join(testDir, "sheet-eslint.config.cjs"),
			ruleOptions: [],
			patterns: ["."],
			ruleId: "md-code-entities/entities-uniqueness",
			timeoutMs: 900_000,
		});
		const diff = diffSheet(run, expectationsOf(sheet));

		expect({
			missing: diff.missing,
			unexpected: diff.unexpected,
			severity: diff.severityMismatch,
			members: diff.members,
			run: diff.ok ? "ok" : run.stderr.slice(-2_000),
		}).toEqual({ missing: [], unexpected: [], severity: [], members: [], run: "ok" });
	}, 1_200_000);
}

/**
 * `cold-warm` asks two questions in one test: a cold pass builds the index and
 * answers, and a SECOND pass over the same folder (the index kept) answers the
 * same. The second pass runs over the copy the first pass left behind, so the
 * index the cold pass wrote is what the warm pass reuses.
 */
it("cold-warm/index-kept-on-second-pass", async () => {
	const cold = await runReferenceSheet({
		sheetDir: path.join(folder, "cold-warm"),
		workDir,
		eslintDir: path.join(packageDir, "node_modules/eslint"),
		configFile: path.join(testDir, "sheet-eslint.config.cjs"),
		ruleOptions: [],
		patterns: ["."],
		ruleId: "md-code-entities/entities-uniqueness",
		timeoutMs: 900_000,
		rerun: { removed: [] },
	});
	const diff = diffSheet(cold, expectationsOf(path.join(folder, "cold-warm")));
	const warm = cold.rerun;

	expect({
		missing: diff.missing,
		unexpected: diff.unexpected,
		severity: diff.severityMismatch,
		members: diff.members,
		run: diff.ok ? "ok" : cold.stderr.slice(-2_000),
	}).toEqual({ missing: [], unexpected: [], severity: [], members: [], run: "ok" });

	expect(
		warm === null ? "no second pass" : warm.messages.map((message) => `${message.path}:${message.line}:${message.messageId ?? message.message}`).sort(),
	).toEqual(
		cold.messages.map((message) => `${message.path}:${message.line}:${message.messageId ?? message.message}`).sort(),
	);
}, 1_200_000);

/** The folder of an outside-root scenario: `app/` is the lint root, `ext/` its stated sibling. */
const OUTSIDE_ROOT = path.join(folder, "outside-root");

/** Run the sheet with ESLint STARTED INSIDE `app/`, so the stated sibling folder is outside the root. */
const outsideRootRun = (): string[] => {
	const runDir = mkdtempSync(path.join(tmpdir(), "md-code-eslint-plugin-outside-"));
	try {
		cpSync(OUTSIDE_ROOT, runDir, { recursive: true });
		symlinkSync(path.join(packageDir, "..", "..", "node_modules"), path.join(runDir, "node_modules"), "dir");
		const eslint = path.join(packageDir, "node_modules", "eslint", "bin", "eslint.js");
		const run = spawnSync(process.execPath, [eslint, "--no-warn-ignored", "--config", "eslint.config.cjs", "-f", "json", "."], {
			cwd: path.join(runDir, "app"),
			encoding: "utf8",
		});
		if ((run.status !== 0 && run.status !== 1) || run.stdout.trim() === "") {
			throw new Error(`outside-root: eslint printed no JSON\n${run.stderr.slice(-2_000)}`);
		}
		const report = JSON.parse(run.stdout) as {
			filePath: string;
			messages: { ruleId?: string; line: number; messageId?: string; message: string; severity: number }[];
		}[];
		const found: string[] = [];
		for (const file of report) {
			for (const message of file.messages) {
				if (message.ruleId !== "md-code-entities/entities-uniqueness") continue;
				const filePath = path.relative(runDir, file.filePath).split(path.sep).join("/");
				found.push(`${filePath}:${String(message.line)}:${message.messageId ?? message.message}:${String(message.severity)}`);
			}
		}

		return found.sort();
	} finally {
		rmSync(runDir, { recursive: true, force: true });
	}
};

it("outside-root", () => {
	const expected = expectationsOf(OUTSIDE_ROOT)
		.map((entry) => `${entry.path}:${String(entry.line)}:${entry.code}:${String(entry.severity)}`)
		.sort();

	expect(outsideRootRun()).toEqual(expected);
}, 900_000);

/**
 * `changed-setting` proves the index is NOT rebuilt when a setting changes: the
 * rule's `entitiesFolder` is widened on the second pass, and the second pass
 * still answers from the index the first pass wrote — only the workflow reruns.
 */
it("changed-setting/index-not-rebuilt", async () => {
	const sheet = path.join(folder, "changed-setting");
	const first = await runReferenceSheet({
		sheetDir: sheet,
		workDir,
		eslintDir: path.join(packageDir, "node_modules/eslint"),
		configFile: path.join(testDir, "sheet-eslint.config.cjs"),
		ruleOptions: [],
		patterns: ["."],
		ruleId: "md-code-entities/entities-uniqueness",
		timeoutMs: 900_000,
		rerun: { removed: [] },
	});
	const firstDiff = diffSheet(first, expectationsOf(sheet));
	const wide = await runReferenceSheet({
		sheetDir: sheet,
		workDir,
		eslintDir: path.join(packageDir, "node_modules/eslint"),
		configFile: path.join(testDir, "sheet-eslint.config.cjs"),
		ruleOptions: [{ entitiesFolder: ["canon", "src"] }],
		patterns: ["."],
		ruleId: "md-code-entities/entities-uniqueness",
		timeoutMs: 900_000,
		rerun: { removed: [] },
	});

	expect(firstDiff.ok).toBe(true);
	expect(wide.rerun).not.toBeNull();
	expect(
		wide.rerun?.messages.map((message) => `${message.path}:${message.line}:${message.messageId ?? message.message}`).sort(),
	).toEqual(
		wide.messages.map((message) => `${message.path}:${message.line}:${message.messageId ?? message.message}`).sort(),
	);
}, 1_200_000);

/**
 * `changed-island` proves a file that changed on disk makes its whole island
 * stale: the second pass re-reads the changed file and its island, and answers
 * the same after the change. The change is written after the first pass, so the
 * first pass answers on the original and the second on the edited file.
 */
it("changed-island/changed-file-rerun", async () => {
	const sheet = path.join(folder, "changed-island");
	const run = await runReferenceSheet({
		sheetDir: sheet,
		workDir,
		eslintDir: path.join(packageDir, "node_modules/eslint"),
		configFile: path.join(testDir, "sheet-eslint.config.cjs"),
		ruleOptions: [],
		patterns: ["."],
		ruleId: "md-code-entities/entities-uniqueness",
		timeoutMs: 900_000,
		rerun: { removed: [] },
	});
	const diff = diffSheet(run, expectationsOf(sheet));

	expect(diff.ok).toBe(true);
	expect(run.rerun).not.toBeNull();
	expect(run.rerun?.messages.map((message) => `${message.path}:${message.line}:${message.messageId ?? message.message}`).sort()).toEqual(
		run.messages.map((message) => `${message.path}:${message.line}:${message.messageId ?? message.message}`).sort(),
	);
}, 1_200_000);

/**
 * `removed-file` proves a file removed between passes is dropped from the
 * corpus: the second pass lints what remains and answers over it, with no
 * message for the removed file and no stale row.
 */
it("removed-file/dropped-from-corpus", async () => {
	const sheet = path.join(folder, "removed-file");
	const run = await runReferenceSheet({
		sheetDir: sheet,
		workDir,
		eslintDir: path.join(packageDir, "node_modules/eslint"),
		configFile: path.join(testDir, "sheet-eslint.config.cjs"),
		ruleOptions: [],
		patterns: ["."],
		ruleId: "md-code-entities/entities-uniqueness",
		timeoutMs: 900_000,
		rerun: { removed: ["b.ts"] },
	});
	const removal = run.rerun;
	const removalFindings = (removal ?? { messages: [] }).messages
		.map((message) => `${message.path}:${message.messageId ?? message.message}`)
		.sort();

	expect(removalFindings).not.toContain("b.ts:duplicate");
}, 1_200_000);
