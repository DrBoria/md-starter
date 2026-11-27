import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

import { analyze } from "../../report/matchers/index";
import { propertyLinks } from "../../report/user-report/data/links";
import { explain } from "../../report/errorTypes/explain";
import { effectiveMembers, ignoredOf } from "../../report/matchers/effective";
import { score } from "../../matcher/properties";

const require = createRequire(import.meta.url);
const main = require("../../dist/main.js");
const { collectOverviewData } = require("../../dist/report/user-report/data/collect.js");
const pluginDir = path.resolve(__dirname, "..", "..");

// Phase X-J — `ignoredProperties` / `ignoredMembers` is ONE source of truth.
//
// The engine's matchers already score a pair WITHOUT the ignored members. Before
// this phase the report models were built from the RAW entities, so an ignored
// member (`id`, `name`) was still painted as a red correspondence: the
// decision-maker said "not compared", the page drew "same". These tests pin the
// law: every model row and every ribbon shows EXACTLY the effective member set —
// no ignored member can produce a row, a link or a red mark anywhere.

const prim = (value: unknown) => ({ kind: "primitive", value });

// Two shapes that share `id` and `name` (the ignored noise) and differ in the
// rest. `getId` is a shared method that is also ignored.
const left = {
	name: "vitalSchema",
	properties: [
		{ name: "id", type: "string" },
		{ name: "name", type: "string" },
		{ name: "status", type: "string" },
		{ name: "detail", type: "string" },
	],
	methods: [
		{ name: "getId", params: [], returnType: "string", line: 10 },
		{ name: "refresh", params: [], returnType: "void", line: 12 },
	],
	extends: ["Base"],
	valueTree: { kind: "object", entries: { id: prim(1), token: prim("a"), kind: prim("x") } },
};

const right = {
	name: "vitalSetSchema",
	properties: [
		{ name: "id", type: "string" },
		{ name: "name", type: "string" },
		{ name: "status", type: "string" },
		{ name: "extra", type: "string" },
	],
	methods: [
		{ name: "getId", params: [], returnType: "string", line: 20 },
		{ name: "reset", params: [], returnType: "void", line: 22 },
	],
	extends: ["Base"],
	valueTree: { kind: "object", entries: { id: prim(1), token: prim("a"), kind: prim("y") } },
};

const IGNORED = ["id", "name", "getId"];

describe("ignored members never reach an entity report model", () => {
	it("every group's rows exclude the ignored members", () => {
		const opts = { ignoredMembers: IGNORED };
		const analysis = analyze(left, right, opts);
		const ignored = new Set(IGNORED);

		for (const [group, model] of Object.entries<any>(analysis)) {
			for (const row of model?.rows ?? []) expect(ignored.has(row.name)).toBe(false);
		}
	});

	it("the ignored property is absent from the property rows, and present without the ignore list", () => {
		const withIgnore = analyze(left, right, { ignoredMembers: IGNORED });
		const without = analyze(left, right, {});

		const names = (model: any) => model.rows.map((row: any) => row.name);
		expect(names(withIgnore.properties)).not.toContain("id");
		expect(names(withIgnore.properties)).not.toContain("name");
		// Without the ignore list the shared `id`/`name` ARE compared — the old
		// behaviour, unchanged.
		expect(names(without.properties)).toContain("id");
		expect(names(without.properties)).toContain("name");
	});

	it("no property ribbon points at an ignored member", () => {
		const opts = { ignoredMembers: IGNORED };
		const analysis = analyze(left, right, opts);
		const ignored = new Set(IGNORED);
		const links = propertyLinks(analysis.properties);

		expect(links.length).toBeGreaterThan(0);
		for (const link of links) {
			expect(ignored.has(link.left?.name)).toBe(false);
			expect(ignored.has(link.right?.name)).toBe(false);
		}
	});

	it("the values tab drops value-tree leaves keyed by an ignored member", () => {
		const opts = { ignoredMembers: IGNORED };
		const analysis = analyze(left, right, opts);
		const names = analysis.values.rows.map((row: any) => row.name);

		expect(names).not.toContain("id");
		expect(names).toContain("token");
	});

	it("the decision's own score is unchanged — the models only stop SHOWING what was never compared", () => {
		const opts = { ignoredMembers: IGNORED };
		const analysis = analyze(left, right, opts);
		// The engine's matcher scored with the same ignore list; the model reports
		// that exact number (the reporting filter does not re-score anything).
		expect(analysis.properties.score).toBe(score(left, right, opts).score);
		expect(analysis.properties.leftCount).toBe(2); // status, detail
		expect(analysis.properties.rightCount).toBe(2); // status, extra
	});
});

describe("explain carries the effective compared-member set", () => {
	it("payload.members lists the compared members, never the ignored ones", () => {
		const opts = { ignoredMembers: IGNORED };
		const members = effectiveMembers(left, right, opts);
		const payload = explain({}, members);

		expect(payload.members).toBe(members);
		expect(payload.members.properties).toEqual(expect.arrayContaining(["status", "detail", "extra"]));
		expect(payload.members.properties).not.toContain("id");
		expect(payload.members.properties).not.toContain("name");
		expect(payload.members.methods).not.toContain("getId");
		expect(payload.members.values).not.toContain("id");
	});

	it("ignoredOf is empty unless the consumer asks — the framework never invents a list", () => {
		expect([...ignoredOf({})]).toEqual([]);
		expect([...ignoredOf({ ignoredMembers: IGNORED })]).toEqual(IGNORED);
	});
});

// End-to-end proof through the whole pipeline: the exact `ignoredProperties`
// the consumer writes in eslint.config.js reaches the OVERVIEW payload, and the
// pair it names carries no correspondence row or ribbon for the ignored members.
const pairOf = (data: any, a: string, b: string) =>
	(data.pairs ?? []).find((pair: any) => {
		const names = [pair.left?.name, pair.right?.name];

		return names.includes(a) && names.includes(b);
	});

describe("ignoredProperties end-to-end: the overview shows only what was compared", () => {
	it("userSchema ↔ accountSchema shares id/name/email but the overview shows none of them", () => {
		const config = main.buildConfig(
			pluginDir,
			{ options: { ignoredProperties: ["id", "name", "email"] } },
			{ roots: ["tests/duplicates"], requireExported: false, verbose: false },
		);
		const result = main.run(config);
		const comp = { ...result, ignoredMembers: config.ignoredMembers, tuning: config.tuning };
		const data = collectOverviewData({ comp, repoRoot: pluginDir, config, catalogPath: null });

		const pair = pairOf(data, "userSchema", "accountSchema");
		expect(pair).toBeTruthy();

		const ignored = new Set(["id", "name", "email"]);
		for (const row of pair.analysis.properties.rows) expect(ignored.has(row.name)).toBe(false);
		for (const link of pair.links.properties) {
			expect(ignored.has(link.left?.name)).toBe(false);
			expect(ignored.has(link.right?.name)).toBe(false);
		}
	});
});
