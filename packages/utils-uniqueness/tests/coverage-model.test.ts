import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);

const { coverageScore, combine, saturate, runPieces, RELIABILITY } = require("../dist/evidence.js");
const { matchStructure } = require("../dist/matcher/structure.js");
const { matchControlFlow, alignSteps } = require("../dist/matcher/control-flow.js");
const { roleOf } = require("../dist/normalize/signature.js");
const { compareObjects } = require("../dist/normalize/object.js");
const { INTERCHANGEABLE_KINDS } = require("../dist/constants.js");
const { parseFunctions, parseParts, setTsConfig, whenReady } = require("../dist/playgrounds/typescript.js");
const { buildCandidate, buildPartCandidate } = require("../dist/normalize/candidate.js");
const { matchSignalsReference } = require("../dist/matcher/index.js");
const { decide } = require("../dist/decision-maker.js");

// ── THE WEIGHTED-COVERAGE MODEL ─────────────────────────────────────────────
//   score(group) = Σ weight(matched facts) / Σ weight(facts of the LARGER side)
// Every fact is counted exactly once: matched → numerator, unmatched →
// denominator only. There is no contra set any more.
const node = (kind: string, label: string, start: number, children: any[] = []) => ({ kind, label, start, children });
const asCandidate = (tree: any) => ({ tree, sideEffects: [], nodes: 20 });
const treeOf = (children: any[]) => ({ kind: "block", label: "block", start: 0, children });
// PLAIN declarations: one form (`var-decl` with no distinguishing label), the cheap
// fact the calibration is about. Identical adjacent ones decay (diversity > quantity).
const decls = (from: number, count: number) =>
	Array.from({ length: count }, (_, at) => node("var-decl", "", from + at));

describe("coverageScore — the raw weighted ratio", () => {
	it("(c) 4 matched of 4 equal-weight facts → 1.0", () => {
		expect(coverageScore(4, 4)).toBe(1);
	});

	it("(c) 4 of 10 equal-weight facts → 0.4", () => {
		expect(coverageScore(4, 10)).toBeCloseTo(0.4, 6);
	});

	it("(c) 4 of 50 equal-weight facts → 0.08", () => {
		expect(coverageScore(4, 50)).toBeCloseTo(0.08, 6);
	});

	it("nothing observed is 0, never a free 1", () => {
		expect(coverageScore(0, 0)).toBe(0);
	});
});

describe("structure — cheap unmatched declarations must not sink a matched body", () => {
	// (a) A = 6 decls + map + reduce + return + 1 decl; B = the same + 6 extra
	// plain declarations. All rare facts matched; the extra cheap declarations
	// only lengthen the denominator.
	it("(a) scores HIGH (≥0.8) when only cheap declarations are unmatched", () => {
		const rare = [node("call", "map", 7), node("call", "reduce", 8), node("return", "return", 9)];
		const a = treeOf([...decls(1, 6), ...rare, node("var-decl", "extra", 10)]);
		const b = treeOf([...decls(1, 6), ...rare, node("var-decl", "extra", 10), ...decls(11, 6)]);
		const { score } = matchStructure(asCandidate(a), asCandidate(b));
		expect(score).toBeGreaterThanOrEqual(0.8);
		// …and the pair reaches the duplicate tier once the other groups agree.
		const signals = {
			signature: { score: 0.9, evidence: {} },
			structure: { score, evidence: {} },
			ast: { score: 0.9, evidence: {} },
			controlFlow: { score: 0.9, evidence: {} },
		};
		expect(decide(asCandidate(a), asCandidate(b), { signals }).tier).toBe("error");
	});

	// (b) A = call + return + destructuring; B = 11 plain declarations + the
	// identical return + destructuring. The matched rare facts outweigh the cheap
	// unmatched declarations.
	it("(b) scores FAR above the naive count ratio (matched rare facts dominate)", () => {
		const a = treeOf([node("call", "reduce", 1), node("return", "return", 2), node("var-decl", "destr", 3)]);
		const b = treeOf([...decls(1, 11), node("return", "return", 12), node("var-decl", "destr", 13)]);
		const { score } = matchStructure(asCandidate(a), asCandidate(b));
		const naive = 2 / 14; // two matched facts of fourteen
		expect(score).toBeGreaterThan(0.45);
		expect(score).toBeGreaterThan(3 * naive);
	});
});

describe("structure — diversity run-discount still applies", () => {
	it("overriding RUN_DECAY changes the coverage of an unequal same-kind run", () => {
		// Five identical adjacent calls against ten: with the decay the denominator's
		// long tail is worth less, so coverage RISES versus no decay.
		const five = treeOf(Array.from({ length: 5 }, (_, at) => node("call", "run", at + 1)));
		const ten = treeOf(Array.from({ length: 10 }, (_, at) => node("call", "run", at + 1)));
		const withDecay = matchStructure(asCandidate(five), asCandidate(ten), {}).score;
		const noDecay = matchStructure(asCandidate(five), asCandidate(ten), { limits: { RUN_DECAY: 1 } }).score;
		expect(withDecay).toBeGreaterThan(noDecay);
	});

	it("runPieces decays a contiguous run and resets a scattered one", () => {
		const contiguous = runPieces([1, 2, 3, 4, 5], 0.2);
		const scattered = runPieces([1, 4, 7, 10, 13], 0.2);
		expect(contiguous[0]).toBeCloseTo(0.2, 6);
		expect(contiguous[4]).toBeLessThan(contiguous[0]);
		expect(scattered.every((piece: number) => Math.abs(piece - 0.2) < 1e-9)).toBe(true);
	});
});

describe("interchangeable rewrites are MATCHED facts, not refutation", () => {
	it("a `for` loop pairs with a `reduce` call and scores above zero", () => {
		const a = treeOf([node("for", "for", 1)]);
		const b = treeOf([node("call", "reduce", 1)]);
		const { score } = matchStructure(asCandidate(a), asCandidate(b));
		expect(score).toBeGreaterThan(0);
	});

	it("control flow pairs interchangeable rewrites via the shared table", () => {
		// The vocabulary is ONE: control flow matches with the same table structure/AST
		// use (`INTERCHANGEABLE_KINDS`), so an `await` and a `.then` `call` are the same
		// mechanism and pair. (This replaces the old "literal run" assertion.)
		expect(alignSteps(["await"], ["call"])).toEqual([[0, 0]]);
	});

	it("the interchangeable table has no redundant group", () => {
		const groups: string[][] = INTERCHANGEABLE_KINDS;
		for (let i = 0; i < groups.length; i += 1) {
			for (let j = 0; j < groups.length; j += 1) {
				if (i === j) continue;
				const subset = groups[i].every((kind) => groups[j].includes(kind));
				expect(subset, `group ${JSON.stringify(groups[i])} ⊆ ${JSON.stringify(groups[j])}`).toBe(false);
			}
		}
	});
});

describe("control flow — weighted coverage", () => {
	it("two empty runs are not perfect (0)", () => {
		const a = { controlFlow: { sequence: [], sequenceSites: [] } } as any;
		expect(matchControlFlow(a, a).score).toBe(0);
	});

	it("an identical non-empty run is fully covered", () => {
		const mk = (keys: string[]) =>
			({
				controlFlow: { sequence: keys, sequenceSites: keys.map((kind, at) => ({ path: "root", kind, line: at + 1 })) },
			}) as any;
		const a = mk(["call", "return"]);
		expect(matchControlFlow(a, a).score).toBeCloseTo(1, 6);
	});
});

describe("control flow — larger-side denominator with the diversity discount", () => {
	const seq = (keys: string[]) => ({
		controlFlow: { sequence: keys, sequenceSites: keys.map((kind, at) => ({ kind, line: at + 1 })) },
	});
	// THE ACCEPTANCE ANCHOR: one side has 30 identical `const` in a row plus a chain of
	// other steps; the other has 2 `const` and the SAME order of everything else. The
	// run/diversity discount means the 30-deep pile is one habit, not 30 facts, so the
	// score lands ~0.8–0.9 — NOT the ~0.1 a naive 4-of-34 count would give.
	it("(anchor) 30 identical const vs 2 const + identical chain lands ~0.8–0.9", () => {
		const left = seq([...Array.from({ length: 30 }, () => "var:const"), "call", "return"]);
		const right = seq(["var:const", "var:const", "call", "return"]);
		const score = matchControlFlow(left, right).score;
		expect(score).toBeGreaterThanOrEqual(0.8);
		expect(score).toBeLessThanOrEqual(0.9);
	});
});

describe("control flow — nested callback steps enter the parent sequence", () => {
	it("u09 .then chain carries its callback if/throw steps and pairs with the await twin", async () => {
		setTsConfig(null);
		await whenReady({});
		const root = path.resolve(__dirname, "..");
		const app = parseFunctions(path.join(root, "tests/duplicates/u09.ts")).find(
			(entry: any) => entry.name === "fetchUserById",
		);
		const canon = parseFunctions(path.join(root, "tests/NOT_duplicates/u09.ts")).find(
			(entry: any) => entry.name === "loadUser",
		);
		expect(app).toBeTruthy();
		expect(canon).toBeTruthy();
		const appCandidate = buildCandidate(app, {});
		const canonCandidate = buildCandidate(canon, {});
		// The branch/throw skeleton lived inside the `.then` callbacks; the parent
		// sequence must now contain it (the nested-function skip is gone).
		expect(appCandidate.controlFlow.sequence).toContain("if");
		expect(appCandidate.controlFlow.sequence).toContain("throw");
		// `.then` calls pair with the `await` twins through the shared table.
		const { score, evidence } = matchControlFlow(appCandidate, canonCandidate, {});
		expect(evidence.rewriteSteps).toBeGreaterThan(0);
		expect(score).toBeGreaterThan(0.3);
	});
});

// ── roleOf / compareObjects — kept from the old evidence suite ──────────────
const prim = (name: string) => ({ kind: "primitive", name });
const objNode = (members: Record<string, unknown>) => ({ kind: "object", members });

describe("normalize/signature — roleOf classifies by the structured kind", () => {
	it("an object node is an OBJECT", () => {
		expect(roleOf(objNode({}))).toBe("object");
	});
	it("a generic reference is an object unless it is array-like", () => {
		expect(roleOf({ kind: "generic", name: "Map", args: [prim("string"), prim("number")] })).toBe("object");
		expect(roleOf({ kind: "generic", name: "Array", args: [prim("string")] })).toBe("array");
	});
	it("a union stays a union", () => {
		expect(roleOf({ kind: "union", members: [prim("string"), prim("null")] })).toBe("union");
	});
});

describe("normalize/object — deep type comparison", () => {
	it("identical object types match", () => {
		expect(compareObjects(objNode({ a: prim("string") }), objNode({ a: prim("string") }))).toBe(1);
	});
	it("a missing key is a mismatch", () => {
		expect(compareObjects(objNode({ a: prim("string"), b: prim("number") }), objNode({ a: prim("string") }))).toBe(0);
	});
	it("any/unknown on one side is a weak match", () => {
		expect(compareObjects(prim("unknown"), prim("string"))).toBe(0.5);
	});
});

// ── END-TO-END: the notice / mergeDeep false duplicate must stay below the floor
describe("end-to-end — notice vs mergeDeep stays below the similar floor", () => {
	it("scores below 0.65 and is not tiered", async () => {
		await whenReady({});
		setTsConfig("/home/legion/Documents/fun/md-starter/packages/follow-architecture/tsconfig.json");
		const notice = parseFunctions(
			"/home/legion/Documents/fun/md-starter/packages/utils-uniqueness/report/notices.ts",
		).find((entry: any) => entry.name === "notice");
		const reducer = parseFunctions("/home/legion/Documents/fun/md-starter/packages/utils/mapping/mergeDeep.ts").find(
			(entry: any) => entry.name === "mergeDeep#anon@18",
		);
		expect(notice).toBeTruthy();
		expect(reducer).toBeTruthy();
		const app = buildCandidate(notice, {});
		const canon = buildCandidate(reducer, {});
		const signals = matchSignalsReference(app, canon, {});
		const decision = decide(app, canon, { signals });
		expect(decision.confidence).toBeLessThan(0.5);
		expect(decision.tier).toBeNull();
	});
});

// ── PARTIAL: a sum block inside a big reducer still matches its canonical ───
describe("end-to-end — the inner sum block reaches the duplicate tier", () => {
	it("a partial block covers its own facts", async () => {
		setTsConfig(null);
		await whenReady({});
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uu-part-"));
		const file = path.join(dir, "sample.ts");
		fs.writeFileSync(
			file,
			`export const sumValues = (): number => {
  let total = 0;
  const items = [1, 2, 3];
  const factor = 2;
  for (const x of items) { total += x * factor; }
  return total;
};
export const aggregateRows = (rows: number[][]) => {
  const out: Record<string, number> = {};
  let index = 0;
  for (const row of rows) {
    index += 1;
    out[String(index)] = row.length;
    {
      let total = 0;
      const items = [1, 2, 3];
      const factor = 2;
      for (const x of items) { total += x * factor; }
      return total;
    }
  }
  return out;
};
`,
			"utf8",
		);

		const parsed = parseFunctions(file);
		const canon = buildCandidate(
			parsed.find((entry: any) => entry.name === "sumValues"),
			{},
		);
		const parts = parseParts(file).map((part: any) => buildPartCandidate(part, {}));
		const scored = parts.map((part: any) => {
			const signals = matchSignalsReference(part, canon, {});
			return { part, decision: decide(part, canon, { signals }) };
		});
		const best = scored.sort((a: any, b: any) => b.decision.confidence - a.decision.confidence)[0];

		expect(best.decision.confidence).toBeGreaterThanOrEqual(0.75);
		expect(best.decision.tier).toBe("error");
	});
});
