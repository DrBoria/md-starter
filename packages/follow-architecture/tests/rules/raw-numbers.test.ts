import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadArchitecture } from "../../main";
import { checkRules } from "../../rules/index";

// RAW BARE NUMBERS typed into CSS (`z-index: 1`, `opacity: .5`, `flex: 2`) are
// values no theme owns, so the architecture linter must catch them exactly like
// a raw `16px` or a raw `#fff`.
//
// The POLICY does not live in this engine: it is the `proper-values` rule in
// the repository's own `architecture.yaml`. These tests load THAT config — the
// same one the repo lint runs — and feed it the literal facts the CSS reader
// produces. Nothing here names a property or a value: the config decides, and a
// change to the config is what changes the outcome.
const CONFIG = fileURLToPath(new URL("../../../../architecture.yaml", import.meta.url));
const arch = loadArchitecture(CONFIG);
const properValues = arch.rules.find((inv) => inv.id === "proper-values");
if (!properValues) throw new Error("architecture.yaml has no `proper-values` rule");

const findingFrom = (item, rule, rel, key, vars) => ({ item, rule, rel, key, vars });

// One literal as `css/value/values.ts` reports it, with the property it was
// written under (the reader attaches `prop` to every template literal).
const literal = (prop, kind, text, unit = null) => ({ prop, kind, text, unit, line: 1 });

// A file of atom code (the rule applies to the UI entities) whose ONE template
// writes ONE declaration with ONE typed literal. `declarations` and the template
// level `literals` carry the same fact, as the real document reader does. A
// `null` fact means the value came from an expression (a theme read), so the
// declaration writes NO literal — the real reader's shape for `${…}`.
const runOn = (fact) => {
	const literals = fact ? [fact] : [];
	const facts = {
		entities: ["atom"],
		entity: { theme: [{}] },
		framework: {
			css: {
				templates: [
					{
						declarations: [{ prop: fact?.prop ?? "z-index", literals, vars: [], exprs: [] }],
						literals,
					},
				],
			},
		},
	};
	const out = [];
	checkRules(
		[properValues],
		{ rel: "packages/components/x/styles.ts", dir: "packages/components/x", basename: "styles.ts", facts },
		out,
		findingFrom,
	);

	return out;
};

describe("rules — raw bare numbers are caught by the configured proper-values branch", () => {
	it("`z-index: 1` is a finding — a layer is a theme value, not a typed number", () => {
		expect(runOn(literal("z-index", "number", "1"))).toHaveLength(1);
	});

	it("`z-index: ${theme.zIndex.content}` is clean — the value comes from the theme", () => {
		// No literal at all: the declaration quoted an expression.
		expect(runOn(null)).toHaveLength(0);
	});

	it("`margin: 0` stays clean — the unitless zero is a legal reset", () => {
		expect(runOn(literal("margin", "number", "0"))).toHaveLength(0);
	});

	it("`opacity: 0.5` is a finding — opacity belongs to the theme's states", () => {
		expect(runOn(literal("opacity", "number", "0.5"))).toHaveLength(1);
	});

	it("`flex: 1` stays clean — `flex-*` is component structure the README lets a component decide", () => {
		expect(runOn(literal("flex", "number", "1"))).toHaveLength(0);
	});

	it("`line-height: 1.5` is a finding — typography belongs to the theme (README §4.2)", () => {
		expect(runOn(literal("line-height", "number", "1.5"))).toHaveLength(1);
	});

	it("`font-weight: 600` is a finding — the theme owns `font.weight` (README §4.2)", () => {
		expect(runOn(literal("font-weight", "number", "600"))).toHaveLength(1);
	});

	it("`width: 100%` stays clean — a full box is not a theme value", () => {
		expect(runOn(literal("width", "percentage", "100%"))).toHaveLength(0);
	});

	it("`width: 33%` is a finding — percentages are typed values too", () => {
		expect(runOn(literal("width", "percentage", "33%"))).toHaveLength(1);
	});
});
