import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

import { analyze } from "../../report/matchers/index";
import { propertyLinks } from "../../report/user-report/data/links";
import type { SourceSpan } from "@md-code/entities-uniqueness/report/user-report/data/fact-links.js";

const require = createRequire(import.meta.url);
const normalizer = require("../../dist/normalizer/index.js");
const { normalizeEntities } = require("../../dist/frameworks/entrypoint.js");

const pluginDir = path.resolve(__dirname, "..", "..");
const FIXTURE = path.join("tests", "duplicates", "mst", "document-type.ts");

const sourceSpan = (): SourceSpan => ({
	startLine: 1,
	lines: fs.readFileSync(path.join(pluginDir, FIXTURE), "utf8").split(/\r?\n/),
});

const entitiesOf = () => {
	const ctx = normalizer.parseAndExtract(path.join(pluginDir, FIXTURE));

	return normalizeEntities(ctx.entities, ctx);
};

const byName = (entities: unknown, name: string): unknown =>
	(entities as { name: string }[]).find((entity) => entity.name === name);

// Z6 — every scored property FACT is its own ribbon on its own range.
//
// `lineIndex` and `hiddenDecoration` pair on a name AND a type. The old report
// drew ONE ribbon on the name at the type's degree, so a 100% name carried the
// type's 50% and the type itself was invisible. The shared splitter places each
// fact where it was compared: the identifier for the name, the written text
// after the key's colon for the type.
describe("property facts are separate ribbons (DocumentData ↔ DocumentStoreModel)", () => {
	const span = sourceSpan();
	const entities = entitiesOf();
	const analysis = analyze(byName(entities, "DocumentData"), byName(entities, "DocumentStoreModel"), {});
	const links = propertyLinks(analysis.properties, { left: span, right: span }) as {
		connectionId: string;
		label: string;
		left: { name: string; line?: number; from?: number; to?: number } | null;
		right: { name: string; line?: number; from?: number; to?: number } | null;
	}[];

	const rowOf = (name: string) => analysis.properties.rows.find((row: { name: string }) => row.name === name);
	const textAt = (line: number, from: number | undefined, to: number | undefined) =>
		from === undefined || to === undefined ? "" : span.lines[line - 1].slice(from, to);

	it("lineIndex yields TWO links — name on the identifier, type on the type text", () => {
		const row = rowOf("lineIndex");
		const name = links.find((link) => link.connectionId === "same:property-name:lineIndex");
		const type = links.find((link) => link.connectionId === "same:property-type:lineIndex");

		expect(name).toBeDefined();
		expect(type).toBeDefined();
		// The NAME agrees fully — the caption does not carry a percent.
		expect(name?.label).toBe("property");
		expect(textAt(name!.left!.line!, name!.left!.from, name!.left!.to)).toBe("lineIndex");
		expect(textAt(name!.right!.line!, name!.right!.from, name!.right!.to)).toBe("lineIndex");
		expect(name!.left!.line).toBe(row.left.line);
		// The TYPE anchors on the written type, never on the name.
		expect(type!.left!.name).toBe(row.left.type);
		expect(textAt(type!.left!.line!, type!.left!.from, type!.left!.to)).toBe("Map<number, Range[]>");
		expect(textAt(type!.right!.line!, type!.right!.from, type!.right!.to)).toBe("Map<number, Range[]>");
	});

	it("a property whose TYPE differs carries its own degree on the type ribbon", () => {
		// Every shared type in the mst fixture agrees, so the partial case is
		// pinned on a model row with two genuinely different written types.
		const lines = ["type Shape = {", "\tcount: number;", "};"];
		const other = ["type Shape = {", "\tcount: string;", "};"];
		const model = {
			rows: [
				{
					name: "count",
					left: { name: "count", type: "number", line: 2 },
					right: { name: "count", type: "string", line: 2 },
					shared: true,
					same: false,
				},
			],
		};
		const partial = propertyLinks(model, {
			left: { startLine: 1, lines },
			right: { startLine: 1, lines: other },
		}) as typeof links;

		const name = partial.find((link) => link.connectionId === "same:property-name:count");
		const type = partial.find((link) => link.connectionId === "same:property-type:count");

		// The name is identical — 100%, no percent printed on it.
		expect(name?.label).toBe("property");
		expect(lines[1].slice(name!.left!.from, name!.left!.to)).toBe("count");
		// The TYPE is the partial fact — the percent is the COMPUTED similarity of
		// the two written types (`number` vs `string` share no identifier token),
		// and it lives on ITS ribbon, never on the 100% name.
		expect(type?.label).toBe("property type · 0%");
		expect(lines[1].slice(type!.left!.from, type!.left!.to)).toBe("number");
		expect(other[1].slice(type!.right!.from, type!.right!.to)).toBe("string");
	});

	it("every shared property row produces one name ribbon and one type ribbon", () => {
		for (const row of analysis.properties.rows) {
			const name = links.filter((link) => link.connectionId === `same:property-name:${row.name}`);
			const type = links.filter((link) => link.connectionId === `same:property-type:${row.name}`);
			expect(name).toHaveLength(1);
			expect(type).toHaveLength(row.shared ? 1 : 0);
		}
	});
});
