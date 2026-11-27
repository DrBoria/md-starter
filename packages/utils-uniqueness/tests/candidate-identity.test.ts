import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate, candidateKey, candidateIndex } = require("../dist/normalize/candidate.js");
const { collectOverviewData } = require("../dist/report/user-report/data/collect.js");

// A candidate's NAME is not a unique identity: two anonymous arrows written on
// the same line both get `fileRoleOf#anon@2`. Keying the report's candidate map
// by `path#name` kept the LAST arrow, so `analyze()` drew the wrong body — the
// finding's decision said `boolean, boolean` while the analysis read `string`.
//
// The fix keys by `path#name@line:column` (candidateKey) and carries the column
// on the finding's places, so the FALLBACK never has to guess.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "candidate-identity-"));
const writeFixture = (name: string, source: string) => {
	const file = path.join(dir, name);
	fs.writeFileSync(file, source, "utf8");

	return file;
};
const rel = (abs: string) => path.relative(os.tmpdir(), abs).split(path.sep).join("/");

// Two arrows on ONE line: one returns boolean, the other string.
const LEFT_SOURCE = `export function fileRoleOf(x: number) {
	return [() => x > 0, () => String(x)];
}
`;
const RIGHT_SOURCE = `export function isPositive(x: number): boolean {
	return x > 0;
}
`;
const RIGHT_TEXT = `export function describeValue(x: number): string {
	return String(x);
}
`;

const candidatesOf = (file: string) =>
	parseFunctions(file).map((descriptor: any) => ({ ...buildCandidate(descriptor, {}), path: rel(file) }));

const buildFinding = ({ leftFile, leftColumn }: { leftFile: string; leftColumn: number }) => ({
	id: `duplicate:${rel(leftFile)}#fileRoleOf#anon@2=>canonical`,
	kind: "duplicate",
	confidence: 0.9,
	// The signature evidence the matcher recorded — the return type it actually scored.
	decision: { signals: [{ key: "signature", evidence: [{ key: "returnTypes", value: "boolean, boolean" }] }] },
	left: { path: rel(leftFile), name: "fileRoleOf#anon@2", line: 2, column: leftColumn },
});

const buildReport = ({
	leftFile,
	rightFile,
	rightName,
	leftColumn,
}: {
	leftFile: string;
	rightFile: string;
	rightName: string;
	leftColumn: number;
}) => {
	const rightCandidate = candidatesOf(rightFile).find((candidate: any) => candidate.name === rightName);
	const finding = {
		...buildFinding({ leftFile, leftColumn }),
		right: {
			path: rightCandidate.path,
			name: rightCandidate.name,
			line: rightCandidate.line,
			column: rightCandidate.column,
		},
	};
	const data = collectOverviewData({
		comp: { findings: [finding], appUtils: candidatesOf(leftFile), canonUtils: [rightCandidate] },
		repoRoot: os.tmpdir(),
		config: {},
	});

	return data.pairs[0];
};

describe("candidate identity — same-line anonymous arrows", () => {
	it("candidateKey is unique for two arrows on one line", async () => {
		await whenReady({});
		const file = writeFixture("same-line.ts", LEFT_SOURCE);
		const candidates = candidatesOf(file);
		const anonymous = candidates.filter((candidate: any) => candidate.name === "fileRoleOf#anon@2");
		expect(anonymous).toHaveLength(2);
		// Same path and name, DIFFERENT columns: the unique keys must diverge.
		expect(anonymous[0].column).not.toBe(anonymous[1].column);
		expect(new Set(anonymous.map(candidateKey)).size).toBe(2);
		const index = candidateIndex(candidates);
		expect(index.byKey.size).toBe(candidates.length);
	});

	it("resolves the boolean arrow, not the last same-line arrow (no cross-talk)", async () => {
		await whenReady({});
		const left = writeFixture("left.ts", LEFT_SOURCE);
		const right = writeFixture("right.ts", RIGHT_SOURCE);
		const pair = buildReport({ leftFile: left, rightFile: right, rightName: "isPositive", leftColumn: 10 });

		expect(pair).toBeTruthy();
		// The matcher scored boolean↔boolean; the analysis must read the SAME body.
		expect(pair.analysis.signature.returnType.left).toBe("boolean");
		expect(pair.analysis.signature.returnType.right).toBe("boolean");
		// The decision's recorded evidence and the analysis agree, reconstructed the
		// same way the report prints it — no `string` leaking from the other arrow.
		expect(`${pair.analysis.signature.returnType.left}, ${pair.analysis.signature.returnType.right}`).toBe(
			"boolean, boolean",
		);
		// A matched return type is a red lane, not two green stubs.
		const lane = pair.connections.find((connection: any) => connection.connectionId === "same:return-type");
		expect(lane).toBeTruthy();
		expect(lane.tone).toBe("same");
	});

	it("resolves the string arrow when the place names its column", async () => {
		await whenReady({});
		const left = writeFixture("left-string.ts", LEFT_SOURCE);
		const right = writeFixture("right-string.ts", RIGHT_TEXT);
		const pair = buildReport({ leftFile: left, rightFile: right, rightName: "describeValue", leftColumn: 23 });

		expect(pair).toBeTruthy();
		expect(pair.analysis.signature.returnType.left).toBe("string");
		expect(pair.analysis.signature.returnType.right).toBe("string");
	});
});
