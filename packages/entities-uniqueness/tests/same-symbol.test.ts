import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const normalizer = require("../dist/normalizer/index.js");
const { normalizeEntities } = require("../dist/frameworks/entrypoint.js");
const { applyFilters } = require("../dist/filter/index.js");
const { sameSymbol } = require("../dist/filter/same-symbol.js");

const pluginDir = path.resolve(__dirname, "..");
const ROOT = "tests/same-symbol";

const pairNames = (m: { a: { name: string }; b: { name: string } }) => [m.a.name, m.b.name].sort().join("|");

const buildConfig = () =>
	main.buildConfig(pluginDir, null, {
		roots: [ROOT],
		thresholds: null,
		weights: null,
		verbose: false,
		out: null,
		requireExported: false,
		include: null,
	});

const parseFile = (rel: string) => {
	const ctx = normalizer.parseAndExtract(path.join(pluginDir, rel));

	return normalizeEntities(ctx.entities, ctx);
};

const RESULT = main.run(buildConfig());
const SHARED = parseFile(`${ROOT}/shared.ts`).find((e: { name: string }) => e.name === "Shared");

describe("two references to one declaration are usage, not duplication", () => {
	it("resolves renamed and qualified aliases to the same declaration", () => {
		const aliases = parseFile(`${ROOT}/alias-usage.ts`);
		const byName = (name: string) => aliases.find((e: { name: string }) => e.name === name);

		const sharedDecl = byName("SharedAlias").resolvedDeclaration;
		expect(sharedDecl).toBeTruthy();
		expect(sharedDecl.file).toContain("shared.ts");
		// The declaration itself declares its OWN shape — it is nobody's alias.
		expect(SHARED.resolvedDeclaration).toBeNull();

		for (const name of ["SharedAlias", "SharedAliasRenamed", "SharedAliasQualified"]) {
			const entity = byName(name);
			expect(entity, name).toBeTruthy();
			expect(entity.resolvedDeclaration, name).toEqual({ file: sharedDecl.file, pos: sharedDecl.pos });
		}
	});

	it("never scores, matches or clusters the alias pair", () => {
		const names = ["SharedAlias", "SharedAliasRenamed", "SharedAliasQualified"];
		for (let i = 0; i < names.length; i += 1) {
			for (let j = i + 1; j < names.length; j += 1) {
				const key = [names[i], names[j]].sort().join("|");
				expect(
					RESULT.matches.find((m: any) => pairNames(m) === key),
					key,
				).toBeFalsy();
				expect(
					RESULT.candidates.find((c: any) => pairNames(c) === key),
					key,
				).toBeFalsy();
				expect(
					RESULT.facts.find(
						(f: any) =>
							(f.type === "extract" ? pairNames({ a: f.left, b: f.right }) : pairNames({ a: f.parent, b: f.child })) ===
							key,
					),
					key,
				).toBeFalsy();
			}
		}
	});

	it("drops the pair by name in the filter registry with a reason", () => {
		const aliases = parseFile(`${ROOT}/alias-usage.ts`);
		const one = aliases.find((e: { name: string }) => e.name === "SharedAlias");
		const two = aliases.find((e: { name: string }) => e.name === "SharedAliasRenamed");

		expect(sameSymbol(one, two)).toBe(true);
		expect(sameSymbol(one, SHARED)).toBe(false);

		const { kept, dropped } = applyFilters([{ a: one, b: two }]);
		expect(kept).toHaveLength(0);
		expect(dropped).toHaveLength(1);
		expect(dropped[0].filter).toBe("drop-same-symbol");
		expect(dropped[0].reason).toMatch(/same declaration/);
	});

	it("still reports two independently declared identical shapes — as extract, at error tier", () => {
		// One pair, one verdict: the pair is also an extraction fact, and extract
		// outranks duplicate (owner's rule).
		const dup = RESULT.matches.find((m: any) => pairNames(m) === "IndependentSnapshotA|IndependentSnapshotB");
		expect(dup).toBeTruthy();
		expect(dup.tier).toBe("extract");
	});
});
