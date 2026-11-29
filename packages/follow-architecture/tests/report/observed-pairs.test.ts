import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { loadArchitecture } from "../../main";
import { createTsProject } from "../../entities/ast";
import { checkFile } from "../../pipeline";
import { observedFor, resetObserved } from "../../report/observed";
import { collectOverviewData } from "../../report/user-report/data/collect";
import { withObserved } from "../../report/user-report/data/graph-entities";
import type { AccessEdge, ObservedEdge } from "../../entities/overview/graph";

// The graph's arrows are the relations the scan JUDGED — whatever the config
// declares, the code really does. These tests pin the engine's aggregate: one row
// per (kind, from entity, to entity) with HOW MANY places do it, HOW MANY were
// refused, and the first place as the exact sentence + file:line.

// `dataRecord` may be imported by a pure function; `closedRecord` may be imported
// by nobody — the same import statement, once allowed and once refused.
const ARCH = {
	nodes: [
		{ slug: "root", name: ".", children: ["src"] },
		{ slug: "src", name: "src", parent: "root", children: ["open.ts", "closed.ts", "reader.ts"] },
		{ slug: "open", name: "open.ts", parent: "src", entity: "dataRecord" },
		{ slug: "closed", name: "closed.ts", parent: "src", entity: "closedRecord" },
		{ slug: "reader", name: "reader.ts", parent: "src", entity: "pureFunction" },
	],
	entities: [
		{
			slug: "dataRecord",
			infer: [{ kind: { own: { is: { equals: "VariableDeclaration" } } } }],
			actions: { import: { where: [{ entity: "pureFunction" }] } },
		},
		{ slug: "closedRecord", infer: [{ kind: { own: { is: { equals: "VariableDeclaration" } } } }] },
		{ slug: "pureFunction", infer: [{ kind: { own: { is: { equals: "FunctionDeclaration" } } } }] },
	],
};

const READER = 'import { Model } from "./open";\nimport { Hidden } from "./closed";\n\nexport function read(): number {\n\treturn Model.id + Hidden.id;\n}\n';
const FILES = ["src/open.ts", "src/closed.ts", "src/reader.ts"];

const env = { root: "" };

beforeAll(() => {
	env.root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-observed-"));
	fs.mkdirSync(path.join(env.root, "src"), { recursive: true });
	fs.writeFileSync(path.join(env.root, "architecture.json"), JSON.stringify(ARCH));
	fs.writeFileSync(path.join(env.root, "src", "open.ts"), "export const Model = { id: 1 };\n");
	fs.writeFileSync(path.join(env.root, "src", "closed.ts"), "export const Hidden = { id: 2 };\n");
	fs.writeFileSync(path.join(env.root, "src", "reader.ts"), READER);
	scan();
});

afterAll(() => {
	resetObserved();
	fs.rmSync(env.root, { recursive: true, force: true });
});

// One full scan of the fixture, the way the CLI does it: every file, one run.
const scan = (): void => {
	resetObserved();
	const arch = loadArchitecture(path.join(env.root, "architecture.json"));
	arch.repoRoot = env.root;
	const project = createTsProject(env.root);
	for (const rel of FILES) checkFile(path.join(env.root, rel), arch, project, FILES, new Map());
};

const imports = (): ObservedEdge[] => observedFor(env.root).filter((r) => r.kind === "import");
const pair = (to: string): ObservedEdge | undefined => imports().find((r) => r.from === "pureFunction" && r.to === to);

describe("the engine aggregates observed relations by entity pair", () => {
	it("keeps one row per (kind, from, to) with the count of places", () => {
		expect(pair("dataRecord")?.count).toBe(1);
		expect(pair("closedRecord")?.count).toBe(1);
		expect(imports().filter((r) => r.to === "dataRecord")).toHaveLength(1);
	});

	it("counts the refused places of a pair that is not allowed", () => {
		expect(pair("dataRecord")?.broken).toBe(0);
		expect(pair("closedRecord")?.broken).toBe(1);
	});

	it("keeps the first place as the exact sentence and its file:line", () => {
		const row = pair("closedRecord");
		expect(row?.sample.file).toBe("src/reader.ts");
		expect(row?.sample.line).toBe(2);
		expect(row?.sample.sentence).toBe("imports `src/closed.ts`");
	});

	it("re-reads a republished file instead of counting it twice", () => {
		const before = observedFor(env.root);
		scan();
		expect(observedFor(env.root)).toEqual(before);
	});
});

describe("the report merges observed arrows with the declared ones", () => {
	const edge = (kind: string, from: string, to: string): AccessEdge => ({
		kind,
		kinds: [kind],
		scope: [],
		from,
		to,
		fromPath: from,
		toPath: to,
		actor: from,
		subject: to,
		same: false,
		via: `entity ${from}`,
		target: to,
	});

	it("gives a declared pair its number, example and refusal count", () => {
		const merged = withObserved([edge("import", "pureFunction", "dataRecord")], imports());
		const at = merged.find((e) => e.kind === "import" && e.to === "dataRecord");
		expect(at?.declared).toBe(true);
		expect(at?.count).toBe(1);
		expect(at?.sample?.file).toBe("src/reader.ts");
	});

	it("keeps a declared-but-never-observed pair, with no number", () => {
		const merged = withObserved([edge("call", "pureFunction", "dataRecord")], imports());
		const at = merged.find((e) => e.kind === "call");
		expect(at?.declared).toBe(true);
		expect(at?.count).toBeUndefined();
	});

	it("adds an observed pair the config never declares", () => {
		const merged = withObserved([edge("import", "pureFunction", "dataRecord")], imports());
		expect(merged.some((e) => e.kind === "import" && e.to === "closedRecord")).toBe(true);
	});

	it("carries the observed rows into the report payload", () => {
		const arch = loadArchitecture(path.join(env.root, "architecture.json"));
		arch.repoRoot = env.root;
		const data = collectOverviewData({
			arch,
			findings: [],
			orphans: [],
			files: FILES,
			repoFiles: FILES,
			repoRoot: env.root,
			architecturePath: path.join(env.root, "architecture.json"),
			project: createTsProject(env.root),
			generatedAt: "2026-01-01T00:00:00.000Z",
		});
		expect(data.access.observed.length).toBeGreaterThan(0);
		const arrow = data.access.entityEdges.find((e) => e.kind === "import" && e.to === "dataRecord");
		expect(arrow?.count).toBe(1);
		expect(arrow?.sample?.line).toBe(1);
		expect(arrow?.broken).toBeUndefined();
	});
});
