import { describe, expect, it } from "vitest";
import { normalizeRule } from "../../rules/normalize";
import { checkRules } from "../../rules/index";

// The `entity` scope object: entity slug → the project-wide pieces carrying it.
// It is navigable as a filter field (`entity.<slug>`) and readable as a
// `$entity.<slug>` reference, with the shape the pipeline attaches. These
// tests pin the SCOPE mechanics; the project-wide classification that fills it
// is exercised through the CLI/ESLint integration.

const findingFrom = (item, rule, rel, key, vars) => ({ item, rule, rel, key, vars });

const ctxOf = (facts) => ({ rel: "a/x.ts", dir: "a", basename: "x.ts", facts });

const run = (raw, ctx) => {
	const out = [];
	checkRules([normalizeRule(raw)], ctx, out, findingFrom);

	return out;
};

describe("rules — the entity scope", () => {
	it("`$entity.<slug>` resolves a project-wide fact in value position", () => {
		const inv = { id: "x", infer: [{ lines: { gt: "$entity.theme.length" } }] };
		// 3 lines vs one theme candidate → 3 > 1 → the filter matches.
		expect(run(inv, ctxOf({ lines: 3, entity: { theme: [{ name: "viking" }] } }))).toHaveLength(1);
		// No entity named → the reference is absent, so nothing matches.
		expect(run(inv, ctxOf({ lines: 3 }))).toHaveLength(0);
	});

	it("a `when` gate reads the project-wide entity array", () => {
		const inv = { id: "g", when: { entity: { theme: { length: { gt: 0 } } } }, infer: [{ lines: { gt: 0 } }] };
		expect(run(inv, ctxOf({ lines: 3, entity: { theme: [{ name: "viking" }] } }))).toHaveLength(1);
		expect(run(inv, ctxOf({ lines: 3, entity: { theme: [] } }))).toHaveLength(0);
		expect(run(inv, ctxOf({ lines: 3 }))).toHaveLength(0);
	});
});
