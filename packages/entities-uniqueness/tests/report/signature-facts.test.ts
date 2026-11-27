import { describe, expect, it } from "vitest";

import { analyze } from "../../report/matchers/index";
import { signatureLinks } from "../../report/user-report/data/links";
import type { SourceSpan } from "@md-code/entities-uniqueness/report/user-report/data/fact-links.js";

// ── W1e: SIGNATURE = one ribbon PER PARAMETER POSITION + one for the return ──
//
// The old single ribbon at the mean degree hid which position agreed. Each
// position now has its own ribbon, anchored on that parameter's written type on
// BOTH sides, at the matcher's own per-position verdict.

const span = (lines: readonly string[]): SourceSpan => ({ startLine: 1, lines });

// Parameter NAMES are local labels (the matcher compares types), but the report
// locates the written type by the name the source uses — so keep them equal.
const entity = (name: string, method: { name: string; paramTypes: string[]; returnType: string }) => ({
	name,
	methods: [
		{
			name: method.name,
			params: method.paramTypes.map((_, index) => (index === 0 ? "data" : `p${index}`)),
			paramTypes: method.paramTypes,
			returnType: method.returnType,
			line: 2,
		},
	],
});

const textAt = (lines: readonly string[], line: number, from?: number, to?: number) =>
	from === undefined || to === undefined ? "" : lines[line - 1].slice(from, to);

describe("signature links split into per-position ribbons and a return ribbon", () => {
	const lines = ["type A = {", "\tfetch(data: Map<number, Range[]>): Promise<string>;", "};"];
	const other = ["type B = {", "\tfetch(data: Map<string, Range[]>): Promise<number>;", "};"];
	const left = entity("A", { name: "fetch", paramTypes: ["Map<number, Range[]>"], returnType: "Promise<string>" });
	const right = entity("B", { name: "fetch", paramTypes: ["Map<string, Range[]>"], returnType: "Promise<number>" });
	const analysis = analyze(left, right, {});
	const links = signatureLinks(analysis.signature, { left: span(lines), right: span(other) }) as any[];

	it("emits one ribbon per parameter position, not one for the whole signature", () => {
		const positions = links.filter((link) => link.connectionId.startsWith("same:signature:fetch:param:"));
		expect(positions).toHaveLength(1);
		const returnLink = links.find((link) => link.connectionId === "same:signature:fetch:return");
		expect(returnLink).toBeTruthy();
	});

	it("the parameter ribbon anchors on the written TYPE both sides and carries the COMPUTED degree", () => {
		const param = links.find((link) => link.connectionId === "same:signature:fetch:param:1");
		// `Map<number, Range[]>` vs `Map<string, Range[]>` share Map+Range but not
		// the argument → a middle degree, printed on THIS ribbon.
		expect(param.label).toMatch(/^parameter type · \d+%$/);
		expect(textAt(lines, param.left.line, param.left.from, param.left.to)).toBe("Map<number, Range[]>");
		expect(textAt(other, param.right.line, param.right.from, param.right.to)).toBe("Map<string, Range[]>");
	});

	it("the return ribbon anchors on the written return type both sides", () => {
		const ret = links.find((link) => link.connectionId === "same:signature:fetch:return");
		expect(textAt(lines, ret.left.line, ret.left.from, ret.left.to)).toBe("Promise<string>");
		expect(textAt(other, ret.right.line, ret.right.from, ret.right.to)).toBe("Promise<number>");
		expect(ret.label).toBe("return type · 50%");
	});

	it("identical types print the bare word (a 100% fact carries no percent)", () => {
		const same = entity("A", { name: "fetch", paramTypes: ["string"], returnType: "Promise<string>" });
		const twin = entity("B", { name: "fetch", paramTypes: ["string"], returnType: "Promise<string>" });
		const sameAnalysis = analyze(same, twin, {});
		const plain = ["type A = {", "\tfetch(data: string): Promise<string>;", "};"];
		const sameLinks = signatureLinks(sameAnalysis.signature, { left: span(plain), right: span(plain) }) as any[];
		const param = sameLinks.find((link) => link.connectionId === "same:signature:fetch:param:1");
		expect(param.label).toBe("parameter type");
	});
});
