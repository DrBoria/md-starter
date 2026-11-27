import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { findCandidates } = require("../dist/matcher/candidates.js");
const { decideFacts } = require("../dist/decision-maker.js");

const pluginDir = path.resolve(__dirname, "..");

const pairKey = (a, b) => [a.name, b.name].sort().join("|");

const stages = (roots) => {
	const config = main.buildConfig(pluginDir, null, {
		roots,
		thresholds: null,
		weights: null,
		verbose: false,
		out: null,
		requireExported: false,
		include: null,
	});
	const { entities } = main.run(config);
	const candidates = findCandidates(entities, { ignoredMembers: config.ignoredMembers, tuning: config.tuning });
	const facts = decideFacts(candidates, {
		weights: config.weights,
		thresholds: config.thresholds,
		tuning: config.tuning,
		ignoredMembers: config.ignoredMembers,
	});

	return { candidates, facts };
};

// An extraction candidate (and the fact it becomes) is made of properties that
// AGREE ON THE CANONICAL TYPE: one field cannot be lifted into a shared type for
// two different types. A same-name/different-type property is evidence, never
// support — and a pair whose shared names all disagree is not a candidate at all.
describe("extraction candidates count only type-agreeing shared properties", () => {
	it("never makes an all-different-type namesake an extraction candidate", () => {
		// tests/duplicates/e14: SensorSample and SensorCalibration share every
		// property NAME and none of the types.
		const { candidates, facts } = stages(["tests/duplicates/e14"]);
		const key = "SensorCalibration|SensorSample";
		expect(candidates.filter((c) => pairKey(c.a, c.b) === key && c.kind === "intersection")).toHaveLength(0);
		expect(facts.filter((f) => f.type === "extract" && pairKey(f.left, f.right) === key)).toHaveLength(0);
	});

	it("keeps a type-mismatched pair as a fact but lists the mismatch as evidence", () => {
		// tests/duplicates/trees: FaqA {question: string, answer: string} vs
		// FaqB {question: string, answer: number} — only `question` agrees.
		const { facts } = stages(["tests/duplicates/trees"]);
		const fact = facts.find((f) => f.type === "extract" && pairKey(f.left, f.right) === "FaqA|FaqB");
		expect(fact).toBeTruthy();
		expect(fact.shared).toEqual(["question"]);
		expect(fact.shared).not.toContain("answer");
		// The mismatched property is not silently dropped: it is stated.
		expect(fact.suggest).toContain("same name, different type: answer");
	});

	it("keeps the type-identical control pair fully shared", () => {
		const { facts } = stages(["tests/duplicates/trees"]);
		const fact = facts.find((f) => f.type === "extract" && pairKey(f.left, f.right) === "FaqA|FaqC");
		expect(fact).toBeTruthy();
		expect([...fact.shared].sort()).toEqual(["answer", "question"]);
		expect(fact.suggest).not.toContain("same name, different type");
	});
});
