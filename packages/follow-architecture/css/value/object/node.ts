"use strict";

// READING a TypeScript node as a path or as text — the primitives the object walk
// and the expression fold build on: what a member chain spells, what a literal
// holds, and what a name is initialised with. Nothing here knows a project, a
// entity or a value vocabulary.

import { Node, type Symbol as MorphSymbol } from "ts-morph";
import { SK } from "@md-code/follow-architecture/entities/ast/tree.js";

// Strip the wrappers that do not change a value: `(x)`, `x as T`, `x!`,
// `x satisfies T`.
const unwrap = (node: Node): Node => {
	let current = node;
	for (;;) {
		if (
			Node.isParenthesizedExpression(current) ||
			Node.isAsExpression(current) ||
			Node.isNonNullExpression(current) ||
			Node.isSatisfiesExpression(current)
		) {
			current = current.getExpression();
			continue;
		}
		if (Node.isTypeAssertion(current)) {
			current = current.getExpression();
			continue;
		}

		return current;
	}
};

// The property names of a member chain, as written: `p.design.colors.section` →
// ["p", "design", "colors", "section"]. A computed access with a non-literal key
// has no static path.
const chainPath = (node: Node): string[] | null => {
	const current = unwrap(node);
	if (Node.isIdentifier(current)) return [current.getText()];
	if (Node.isPropertyAccessExpression(current)) {
		const head = chainPath(current.getExpression());
		if (!head) return null;

		return [...head, current.getName()];
	}
	if (Node.isElementAccessExpression(current)) {
		const argument = current.getArgumentExpression();
		if (!argument || !Node.isStringLiteral(argument)) return null;
		const head = chainPath(current.getExpression());
		if (!head) return null;

		return [...head, argument.getLiteralText()];
	}

	return null;
};

// The leftmost expression of a member chain — the identifier the chain starts
// from. `p.design.colors.section` → `p`.
const rootIdentifierOf = (node: Node): Node => {
	let current = unwrap(node);
	for (;;) {
		if (Node.isPropertyAccessExpression(current) || Node.isElementAccessExpression(current)) {
			current = unwrap(current.getExpression());
			continue;
		}

		return current;
	}
};

// The value a literal node spells, as text; a number is its spelling (`8`), so
// an interpolation concatenates the way the template intended.
const literalTextOf = (node: Node): string | null => {
	const current = unwrap(node);
	if (Node.isStringLiteral(current) || Node.isNoSubstitutionTemplateLiteral(current)) return current.getLiteralText();
	if (Node.isNumericLiteral(current)) return current.getText();
	if (
		Node.isPrefixUnaryExpression(current) &&
		current.getOperatorToken() === SK.MinusToken &&
		Node.isNumericLiteral(current.getOperand())
	)
		return `-${current.getOperand().getText()}`;

	return null;
};

// The initializer of the variable a name is bound to, whatever file declares it.
// The symbol walk is ts-morph's (imports followed), so a value imported from
// another module is read the same way as one declared above the template.
const declarationInitializer = (declarations: readonly Node[]): Node | null => {
	for (const declaration of declarations) {
		if (Node.isVariableDeclaration(declaration)) return declaration.getInitializer() ?? null;
		// A default export is not a variable declaration: `export default {…}`
		// and `export default name` carry the value in an export assignment, so
		// following the import must read that expression (a part exported as a
		// default object is exactly this shape).
		if (Node.isExportAssignment(declaration)) return declaration.getExpression();
	}

	return null;
};

// A shorthand property (`{ elements }`) binds its VALUE through the property
// symbol, not the name: ask the checker what the shorthand's value symbol is,
// so the import/const behind it is followed like any other name.
const valueSymbol = (symbol: MorphSymbol): MorphSymbol => {
	for (const declaration of symbol.getDeclarations() ?? []) {
		if (!Node.isShorthandPropertyAssignment(declaration)) continue;
		const resolved = declaration.getProject().getTypeChecker().getShorthandAssignmentValueSymbol(declaration);
		if (resolved) return resolved;
	}

	return symbol;
};

const initializerOf = (node: Node): Node | null => {
	const current = unwrap(node);
	if (!Node.isIdentifier(current)) return null;
	const raw = current.getSymbol();
	if (!raw) return null;
	const symbol = valueSymbol(raw);
	const own = declarationInitializer(symbol.getDeclarations() ?? []);
	if (own) return own;
	// The name is an IMPORT: follow it to the declaration in its own module, so a
	// value composed from imported parts is readable.
	const aliased = symbol.getAliasedSymbol?.() ?? symbol;
	if (aliased === symbol) return null;

	return declarationInitializer(aliased.getDeclarations() ?? []);
};

// A property's own key, without the quotes a string key is written with.
const UNQUOTED_KEY = /^["']|["']$/g;
const keyOf = (name: string): string => name.replace(UNQUOTED_KEY, "");

export { unwrap, chainPath, rootIdentifierOf, literalTextOf, keyOf, initializerOf };
