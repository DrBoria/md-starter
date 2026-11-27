"use strict";

// The VALUE TREE of an initializer: what the entity stands for, value by value.
//
// The shape matchers compare names and types; two objects can share a shape and
// hold completely different values, or hold the SAME values under different
// names (a renamed copy). This module records the initializer as a tree so the
// values matcher can deep-compare it:
//
//   { kind: "primitive", value }        a string / number / boolean / null
//   { kind: "array", items: [...] }     order matters
//   { kind: "object", entries: {...} }  key order does NOT matter
//   { kind: "function" }                a marker — bodies are never compared
//   { kind: "opaque", text }            legacy: a comparable text leaf (kept so
//                                       an old serialized catalog still walks)
//   { kind: "unresolved", text }        a value we could NOT obtain (a reference
//                                       to a parameter, a call, a dynamic
//                                       expression, an external package without
//                                       source). NEVER compared by text: it
//                                       carries no value evidence.
//
// ── A REFERENCE IS NOT A VALUE BY ITSELF ────────────────────────────────────
//
// `{ list, get }` names variables, it does not hold values. Two routers that
// both write `{ list, get }` share ref NAMES, not values, so comparing the text
// `ref:list` would call two different routers a renamed copy. If the reference
// can be RESOLVED — a `const`/`let` whose initializer is a literal — the value
// underneath is what participates (`SHARED_SETTINGS` imported into two modules
// resolves to the SAME tree: a legitimate duplicate). If it cannot (parameter,
// call result, function, external source), the leaf is `unresolved` and the
// values matcher throws it away instead of matching it by name.
//
// The tree is data, not code: it is safe to serialize into the catalog.

import { SyntaxKind } from "ts-morph";

const call = (node, method, ...args) =>
	node && typeof node[method] === "function" ? node[method](...args) : undefined;
const nodeKind = (node) => (node && typeof node.getKind === "function" ? node.getKind() : null);

// A depth cap keeps a pathological literal from producing an unbounded tree.
const MAX_DEPTH = 12;
// How many reference hops (`A → B → C`) a single leaf may follow. A deeper
// chain is treated as unresolvable, not chased forever.
const MAX_REF_DEPTH = 8;
// A whole-tree budget: a pathological initializer stops at this many nodes,
// and everything beyond it is `unresolved` rather than an ever-growing tree.
const MAX_NODES = 200;

const textOf = (node) =>
	String(call(node, "getText") ?? "")
		.replace(/\s+/g, " ")
		.trim();
const unresolved = (node, text = undefined) => ({ kind: "unresolved", text: text ?? textOf(node) });

const primitiveOf = (node) => {
	const k = nodeKind(node);
	if (k === SyntaxKind.StringLiteral || k === SyntaxKind.NoSubstitutionTemplateLiteral)
		return { kind: "primitive", value: `s:${call(node, "getLiteralValue") ?? call(node, "getText")}` };
	if (k === SyntaxKind.NumericLiteral) return { kind: "primitive", value: `n:${call(node, "getText")}` };
	if (k === SyntaxKind.TrueKeyword) return { kind: "primitive", value: "b:true" };
	if (k === SyntaxKind.FalseKeyword) return { kind: "primitive", value: "b:false" };
	if (k === SyntaxKind.NullKeyword) return { kind: "primitive", value: "null" };
	if (k === SyntaxKind.PrefixUnaryExpression) {
		// `-1` is a static value, not a dynamic expression: read it as a number.
		const operator = call(node, "getOperatorToken");
		const operand = call(node, "getOperand");
		if (nodeKind(operand) === SyntaxKind.NumericLiteral) {
			const token = call(operator, "getText");
			if (token === "-" || token === "+") return { kind: "primitive", value: `n:${token}${call(operand, "getText")}` };
		}
	}

	return null;
};

// Strip the assertion wrappers (`as const`, `satisfies X`, parens) — the value
// is what stands under them.
const unwrap = (node) => {
	let n = node;
	for (let i = 0; i < 8 && n; i += 1) {
		const k = nodeKind(n);
		if (
			k === SyntaxKind.ParenthesizedExpression ||
			k === SyntaxKind.AsExpression ||
			k === SyntaxKind.SatisfiesExpression ||
			k === SyntaxKind.TypeAssertionExpression
		) {
			n = call(n, "getExpression");
			continue;
		}
		break;
	}

	return n;
};

const isFunctionNode = (node) => {
	const k = nodeKind(node);
	return k === SyntaxKind.ArrowFunction || k === SyntaxKind.FunctionExpression || k === SyntaxKind.MethodDeclaration;
};

// An initializer a reference may stand for: a literal, a container, a negative
// literal, or another reference (followed recursively). A function body, a call,
// a `new`, a dynamic expression — none of these is a value we can read.
const STATIC_INITIALIZER_KINDS = new Set([
	SyntaxKind.ObjectLiteralExpression,
	SyntaxKind.ArrayLiteralExpression,
	SyntaxKind.StringLiteral,
	SyntaxKind.NumericLiteral,
	SyntaxKind.TrueKeyword,
	SyntaxKind.FalseKeyword,
	SyntaxKind.NullKeyword,
	SyntaxKind.NoSubstitutionTemplateLiteral,
	SyntaxKind.PrefixUnaryExpression,
	SyntaxKind.Identifier,
]);

// The declaration an identifier points at, through import aliases and
// re-exports, plus a STABLE identity for cycle detection. Null when the symbol
// cannot be followed or has no initializer (a parameter, an external `.d.ts`
// declaration, a function — all unresolvable by construction).
const declaredInitializer = (identifier) => {
	const symbol = call(identifier, "getSymbol");
	if (!symbol) return null;
	let target = symbol;
	try {
		if (typeof target.isAlias === "function" && target.isAlias()) target = target.getAliasedSymbol();
	} catch {
		return null;
	}
	let declarations;
	try {
		declarations = target && typeof target.getDeclarations === "function" ? target.getDeclarations() : null;
	} catch {
		return null;
	}
	const decl = declarations && declarations[0];
	if (!decl) return null;
	const init = call(decl, "getInitializer");
	if (!init) return null;
	const sourceFile = call(decl, "getSourceFile");
	const file = sourceFile ? call(sourceFile, "getFilePath") : "";
	const key = `${file}#${call(decl, "getStart") ?? ""}`;

	return { init, key };
};

// Resolve one identifier to the tree of its declaration's initializer, or null
// when it cannot be resolved. `state.seen` is the current reference chain (cycle
// guard); the entry is removed on the way out so sibling references of the same
// symbol resolve independently.
const resolveIdentifier = (identifier, state, depth, refDepth) => {
	if (refDepth >= MAX_REF_DEPTH || state.count >= MAX_NODES) return null;
	const declared = declaredInitializer(identifier);
	if (!declared || state.seen.has(declared.key)) return null;
	const initializer = unwrap(declared.init);
	if (!initializer || !STATIC_INITIALIZER_KINDS.has(nodeKind(initializer)) || isFunctionNode(initializer)) return null;
	state.seen.add(declared.key);
	try {
		return buildTree(declared.init, depth + 1, state, refDepth + 1);
	} finally {
		state.seen.delete(declared.key);
	}
};

const buildTree = (node, depth = 0, state = null, refDepth = 0) => {
	const ctx = state ?? { seen: new Set(), count: 0 };
	if (ctx.count >= MAX_NODES) return unresolved(node);
	ctx.count += 1;
	const n = unwrap(node);
	if (!n || depth > MAX_DEPTH) return unresolved(node);

	const prim = primitiveOf(n);
	if (prim) return prim;

	const k = nodeKind(n);
	if (isFunctionNode(n)) return { kind: "function" };

	if (k === SyntaxKind.ArrayLiteralExpression) {
		const items = (call(n, "getElements") || []).map((el) => buildTree(el, depth + 1, ctx, refDepth));

		return { kind: "array", items };
	}

	if (k === SyntaxKind.ObjectLiteralExpression) {
		const entries = {};
		for (const member of call(n, "getProperties") || []) {
			const name = call(member, "getName");
			if (!name) continue;
			if (call(member, "isMethodDeclaration")) {
				entries[name] = { kind: "function" };
				continue;
			}
			if (call(member, "isShorthandPropertyAssignment")) {
				// `{ x }` stands for the value of `x`. Resolve it when possible; a
				// parameter / function / external name carries no readable value.
				const nameNode = call(member, "getNameNode") ?? member;
				entries[name] = resolveIdentifier(nameNode, ctx, depth, refDepth) ?? unresolved(member, `ref:${name}`);
				continue;
			}
			if (call(member, "isSpreadAssignment")) {
				// `{...base}` is dynamic: the spread target is not a literal value.
				entries[`…${textOf(call(member, "getExpression"))}`] = unresolved(member, "spread");
				continue;
			}
			const initializer = call(member, "getInitializer");
			entries[name] = initializer ? buildTree(initializer, depth + 1, ctx, refDepth) : unresolved(member, "undefined");
		}

		return { kind: "object", entries };
	}

	// A bare identifier reference: follow it to its declaration's initializer.
	if (k === SyntaxKind.Identifier) {
		const resolved = resolveIdentifier(n, ctx, depth, refDepth);

		return resolved ?? unresolved(n, `ref:${textOf(n)}`);
	}

	// A call, a property read, a template with holes, a binary expression — a
	// dynamic value we cannot obtain. It is NOT compared by text: two different
	// `getConfig()` calls are not the same value, and neither is a call and a
	// variable that happens to share a spelling.
	return unresolved(n);
};

export { buildTree };
