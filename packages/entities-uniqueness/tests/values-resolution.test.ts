import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const normalizer = require("../dist/normalizer/index.js");
const { normalizeEntities } = require("../dist/frameworks/entrypoint.js");
const { matchSignals } = require("../dist/matcher/index.js");
const { decide } = require("../dist/decision-maker.js");
const { score } = require("../dist/matcher/values.js");
const { build } = require("../dist/report/matchers/values/model.js");
const { valuesLinks, linesOfLeaves } = require("../dist/report/user-report/data/values.js");

const pluginDir = path.resolve(__dirname, "..");

const load = (rel) => {
	const ctx = normalizer.parseAndExtract(path.join(pluginDir, "tests", rel));
	return normalizeEntities(ctx.entities, ctx);
};

const find = (entities, name) => {
	const e = entities.find((x) => x.name === name);
	expect(e, `entity ${name} should be extracted`).toBeTruthy();

	return e;
};

const prim = (value) => ({ kind: "primitive", value });
const obj = (entries) => ({ kind: "object", entries });
const unresolvedRef = (text) => ({ kind: "unresolved", text });

describe("references resolve to values when possible", () => {
	const entities = load("values-resolution/resolution.ts");

	it("a wrapper over the SAME imported const resolves to the same value tree", () => {
		const a = find(entities, "WRAP_SAME_A");
		const b = find(entities, "WRAP_SAME_B");
		// The shorthand is NOT a `ref:` text leaf any more: it is the object it
		// points at, through the import alias.
		expect(a.valueTree.entries.settings.kind).toBe("object");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(true);
		expect(v.evidence.identical).toBe(true);
		expect(decide(a, b, { signals: matchSignals(a, b, {}) }).isError).toBe(true);
	});

	it("wrappers over DIFFERENT imported consts do not match", () => {
		const a = find(entities, "WRAP_DIFF_A");
		const b = find(entities, "WRAP_DIFF_B");
		const v = matchSignals(a, b, {}).values;
		expect(v.evidence.identical).toBe(false);
	});

	it("shorthand refs to functions are UNRESOLVED — no value evidence at all", () => {
		const a = find(entities, "ROUTER_REFS_A");
		const b = find(entities, "ROUTER_REFS_B");
		expect(a.valueTree.entries.list.kind).toBe("unresolved");
		expect(a.valueTree.entries.get.kind).toBe("unresolved");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(false);
		expect(decide(a, b, { signals: matchSignals(a, b, {}) }).isError).toBe(false);
	});

	it("two unresolved refs are never matched by their ref-name text", () => {
		const a = { valueTree: obj({ list: unresolvedRef("ref:list") }) };
		const b = { valueTree: obj({ list: unresolvedRef("ref:list") }) };
		const v = score(a, b);
		expect(v.hasEvidence).toBe(false);
		expect(v.evidence.identical).toBe(false);
	});

	it("positional pairing refuses a ref-only tree pair", () => {
		const a = find(entities, "REF_POS_A");
		const b = find(entities, "REF_POS_B");
		expect(a.valueTree.entries.alpha.kind).toBe("unresolved");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(false);
		expect(decide(a, b, { signals: matchSignals(a, b, {}) }).isError).toBe(false);
	});

	it("mixed real values + refs: only the real values count", () => {
		const a = find(entities, "MIXED_A");
		const b = find(entities, "MIXED_B");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(true);
		expect(v.evidence.identical).toBe(true);
		// count/match/items[0]/items[1] = 3 real values; the ref adds no mass.
		expect(v.evidence.mass).toBe(3);
	});

	it("two real value leaves are not enough for the identical fast path", () => {
		const a = find(entities, "TWO_A");
		const b = find(entities, "TWO_B");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(false);
		expect(v.evidence.identical).toBe(false);
		expect(decide(a, b, { signals: matchSignals(a, b, {}) }).isError).toBe(false);
	});

	it("a cyclic self-reference terminates and stays unresolved", () => {
		const a = find(entities, "CYCLE_A");
		// One level of the cycle expands (the declaration's own literal); the
		// nested reference back to it is cut off by the cycle guard.
		expect(a.valueTree.entries.self.kind).toBe("object");
		expect(a.valueTree.entries.self.entries.self.kind).toBe("unresolved");
		expect(a.valueTree.entries.label).toEqual({ kind: "primitive", value: "s:cycle" });
		const v = matchSignals(a, a, {}).values;
		expect(v.hasEvidence).toBe(true);
		expect(v.evidence.identical).toBe(true);
	});
});

describe("owner screenshots: routers of refs are not duplicates", () => {
	const entities = load("values-resolution/screenshot-cases.ts");

	it("allergiesRouter vs NOTHING_TAKEN carries no value evidence", () => {
		const a = find(entities, "allergiesRouter");
		const b = find(entities, "NOTHING_TAKEN");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(false);
		expect(decide(a, b, { signals: matchSignals(a, b, {}) }).isError).toBe(false);
	});

	it("documentsRouter vs the permissions context carries no value evidence", () => {
		const a = find(entities, "documentsRouter");
		const b = find(entities, "permissionsCtx");
		const v = matchSignals(a, b, {}).values;
		expect(v.hasEvidence).toBe(false);
		expect(decide(a, b, { signals: matchSignals(a, b, {}) }).isError).toBe(false);
	});

	it("DATE_PRESET_DAYS vs its copy is a duplicate", () => {
		const a = find(entities, "DATE_PRESET_DAYS");
		const b = find(entities, "DATE_PRESET_DAYS_COPY");
		const signals = matchSignals(a, b, {});
		expect(signals.values.hasEvidence).toBe(true);
		expect(signals.values.evidence.identical).toBe(true);
		const decision = decide(a, b, { signals });
		expect(decision.isError).toBe(true);
		expect(decision.reason).toMatch(/renamed copy/);
	});
});

describe("unresolved leaves are never red value pairs", () => {
	it("both sides unresolved → no row at all", () => {
		const left = { name: "L", valueTree: obj({ x: prim("n:1"), list: unresolvedRef("ref:a") }) };
		const right = { name: "R", valueTree: obj({ x: prim("n:1"), list: unresolvedRef("ref:b") }) };
		const model = build(left, right, {});
		expect(model.rows.find((r) => r.name === "list")).toBeUndefined();
		const x = model.rows.find((r) => r.name === "x");
		expect(x.shared).toBe(true);
	});

	it("one side unresolved → the real side is a unique (green) row", () => {
		const left = { name: "L", valueTree: obj({ value: prim("n:1") }) };
		const right = { name: "R", valueTree: obj({ value: unresolvedRef("ref:x") }) };
		const model = build(left, right, {});
		const row = model.rows.find((r) => r.name === "value");
		expect(row).toBeTruthy();
		expect(row.shared).toBe(false);
		expect(row.left).toEqual({ text: "1" });
		expect(row.right).toBeNull();
	});
});

describe("linesOfLeaves anchors the VALUE after the colon, not the key", () => {
	const spanOf = (lines, startLine = 1) => ({ startLine, lines });

	it('row `"7": 7,` anchors the value 7, not the key', () => {
		const tree = obj({ "7": prim("n:7") });
		const lines = ['\t"7": 7,'];
		const map = linesOfLeaves(tree, spanOf(lines));
		expect(map.get("7")).toEqual({ line: 1, from: 6, to: 7 });
	});

	it('row `"14": 14` anchors the value 14, not the key', () => {
		const tree = obj({ "14": prim("n:14") });
		const map = linesOfLeaves(tree, spanOf(['\t"14": 14,']));
		expect(map.get("14")).toEqual({ line: 1, from: 7, to: 9 });
	});

	it("nested single-line `{ a: { b: 7 } }` anchors b's value", () => {
		const line = "const X = { a: { b: 7 } };";
		const tree = obj({ a: obj({ b: prim("n:7") }) });
		const map = linesOfLeaves(tree, spanOf([line]));
		expect(map.get("a.b").line).toBe(1);
		expect(map.get("a.b").from).toBe(line.lastIndexOf("7"));
	});

	it("a value repeated on one line advances the column, not the line", () => {
		const line = "const A = { x: 7, y: 7 };";
		const tree = obj({ x: prim("n:7"), y: prim("n:7") });
		const map = linesOfLeaves(tree, spanOf([line]));
		expect(map.get("x").line).toBe(1);
		expect(map.get("y").line).toBe(1);
		expect(map.get("y").from).toBeGreaterThan(map.get("x").from);
		expect(map.get("y").from).toBe(line.lastIndexOf("7"));
	});

	it("DATE_PRESET-style links anchor on the values after the colon", () => {
		const tree = () => obj({ "7": prim("n:7"), "14": prim("n:14"), "30": prim("n:30"), "90": prim("n:90") });
		const model = build({ name: "A", valueTree: tree() }, { name: "B", valueTree: tree() }, {});
		const lines = ["export const DATE_PRESET_DAYS = {", '\t"7": 7,', '\t"14": 14,', '\t"30": 30,', '\t"90": 90,', "};"];
		const links = valuesLinks(model, spanOf(lines), spanOf(lines));
		const seven = links.find((l) => l.connectionId === "same:value:7");
		expect(seven.tone).toBe("same");
		expect(seven.left).toMatchObject({ line: 2, from: 6, to: 7 });
		expect(seven.right).toMatchObject({ line: 2, from: 6, to: 7 });
	});
});
