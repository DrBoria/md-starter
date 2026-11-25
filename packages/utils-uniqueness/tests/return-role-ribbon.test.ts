import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { whenReady, parseFunctions } = require("../dist/playgrounds/typescript.js");
const { buildCandidate } = require("../dist/normalize/candidate.js");
const { collectOverviewData } = require("../dist/report/user-report/data/collect.js");

// ── W1d: RETURN TYPE and RETURN ROLE are separate scored facts ──────────────
//
// The return-type ribbon carries ONLY the type fact (its own computed degree,
// `role` never appended). The role is a scored fact of its own (`returnRoleMatch`)
// and draws its OWN ribbon anchored on the return expression range.

const writeFixture = (source: string) => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "return-role-"));
	const file = path.join(dir, "sample.ts");
	fs.writeFileSync(file, source, "utf8");
	return file;
};

const rel = (abs: string) => path.relative(os.tmpdir(), abs).split(path.sep).join("/");

const candidateOf = (file: string, name: string) => {
	const descriptor = parseFunctions(file).find((entry: any) => entry.name === name);
	if (!descriptor) throw new Error(`function ${name} not found`);
	return { ...buildCandidate(descriptor, {}), path: rel(file) };
};

const pairOf = (leftSource: string, rightSource: string, leftName: string, rightName: string) => {
	const leftFile = writeFixture(leftSource);
	const rightFile = writeFixture(rightSource);
	const leftCandidate = candidateOf(leftFile, leftName);
	const rightCandidate = candidateOf(rightFile, rightName);
	const finding = {
		id: `duplicate:${leftCandidate.path}#${leftName}=>${rightCandidate.path}#${rightName}`,
		kind: "duplicate",
		confidence: 0.9,
		left: { path: leftCandidate.path, name: leftName, line: 1 },
		right: { path: rightCandidate.path, name: rightName, line: 1 },
	};
	const data = collectOverviewData({
		comp: { findings: [finding], appUtils: [leftCandidate], canonUtils: [rightCandidate] },
		repoRoot: os.tmpdir(),
		config: {},
	});
	return data.pairs[0];
};

const linkOf = (pair: any, id: string) => pair.connections.find((conn: any) => conn.connectionId === id);

describe("return role is its own ribbon, apart from the return type", () => {
	it("same role prints the bare word; the return-type caption never mentions role", async () => {
		await whenReady({});
		const pair = pairOf(
			`export function alpha(): boolean {\n\tconst doubled = 1;\n\treturn doubled > 0;\n}`,
			`export function beta(): boolean {\n\tconst doubled = 2;\n\treturn doubled > 0;\n}`,
			"alpha",
			"beta",
		);
		const role = linkOf(pair, "same:return-role");
		const returnType = linkOf(pair, "same:return-type");
		expect(role).toBeTruthy();
		expect(role.label).toBe("return role");
		expect(returnType).toBeTruthy();
		expect(returnType.label).not.toContain("role");
		expect(role.marks?.length ?? 0).toBeGreaterThan(0);
	});

	it("a differing role is a partial fact on the role ribbon, and the type keeps its own degree", async () => {
		await whenReady({});
		const pair = pairOf(
			`export function alpha(): number[] {\n\treturn [1];\n}`,
			`export function beta(): { x: number } {\n\treturn { x: 1 };\n}`,
			"alpha",
			"beta",
		);
		const role = linkOf(pair, "same:return-role");
		const returnType = linkOf(pair, "same:return-type");
		expect(role).toBeTruthy();
		// array vs object: the roles differ → the generic partial tier.
		expect(role.label).toBe("return role · 50%");
		expect(returnType).toBeTruthy();
		// The two written types share no identifier token (number[] vs {x:number}
		// share `number`), so the percent is COMPUTED, not 50 by construction.
		expect(returnType.label).toContain("return type");
		expect(returnType.label).not.toBe("return type · 50%");
		expect(role.marks?.length ?? 0).toBeGreaterThan(0);
	});
});
