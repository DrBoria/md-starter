import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadArchitecture } from "../../main";
import { classifyEntities } from "../../code-entities/classify";

// A module-scope `const` is a NAME FOR A VALUE — the architecture.yaml `constant`
// entity decides which initializer kinds count. These tests load THAT config (the
// same one the repo lint runs) and ask it about the two shapes a bare literal
// list used to miss:
//
//   const SK = ts.SyntaxKind          // initializer kind: PropertyAccessExpression
//   const S = new Set([1])            // initializer kind: NewExpression
//
// Both are immutable bindings holding a value, so both must classify as
// `constant`. Nothing here hardcodes the answer: the config decides, and a change
// to the config is what changes the outcome.
const CONFIG = fileURLToPath(new URL("../../../../architecture.yaml", import.meta.url));
const arch = loadArchitecture(CONFIG);

// A candidate exactly as the AST reader reports a module-scope `const`: a
// VariableDeclaration at file scope (no piece), not mutable, with an initializer
// of the given kind.
const constCandidate = (name, initializerKind) => ({
	kind: { own: { is: "VariableDeclaration" }, initializer: { is: initializerKind } },
	name,
	mutable: false,
	location: { path: "entities/tree/node.ts", piece: null },
	line: 1,
	returns: [],
	calls: [],
	assignments: [],
});

const entityOf = (candidate) => classifyEntities([candidate], arch.entities).candidates[0].entity;

describe("constant entity infers a name-for-a-value initializer", () => {
	it("`const SK = ts.SyntaxKind` (PropertyAccessExpression) is a constant", () => {
		expect(entityOf(constCandidate("SK", "PropertyAccessExpression"))).toBe("constant");
	});

	it("`const UNWRAPPED = new Set([...])` (NewExpression) is a constant", () => {
		expect(entityOf(constCandidate("UNWRAPPED", "NewExpression"))).toBe("constant");
	});

	it("already-covered initializers still classify: a call and a literal", () => {
		expect(entityOf(constCandidate("F", "CallExpression"))).toBe("constant");
		expect(entityOf(constCandidate("N", "NumericLiteral"))).toBe("constant");
	});
});
