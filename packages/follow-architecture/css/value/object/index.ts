"use strict";

// WHAT A NAME OR A MEMBER CHAIN READS: a map's own bound variable, a path into
// an object literal, a local value, a dynamic index over an object, or a value
// only the runtime knows. The path walk itself lives in `./path` and the dynamic
// index in `./members`; this module is the dispatch that chooses between them.
//
// A path is handled BEFORE the dynamic test, so a path that simply does not
// exist (`spec.colors.typo`) is a reported problem, not a silently dynamic value.

import { Node } from "ts-morph";
import { chainPath, initializerOf, rootIdentifierOf, unwrap } from "./node";
import { pathReadings, pathValueOf } from "./path";
import { objectMemberValues } from "./members";
import { oneValue, noValue, dynamicValue, absentResult, type Bindings, type ValueResult } from "../pieces";
import type { Scope } from "../scope";
import { firstLine } from "../../../utils/text";

// The identifier a member chain starts from, when the whole chain is a static
// path (`sizes.desktop.width` → `sizes`); otherwise there is no name to follow.
const nameRootOf = (node: Node): Node | null => {
	const path = chainPath(node);
	const root = rootIdentifierOf(node);

	return path && Node.isIdentifier(root) ? root : null;
};

// A local value: a `const`'s literal initializer, or a path through a local
// object literal (`const sizes = {...}; sizes.desktop.width`). Only statically
// readable shapes qualify; anything else is answered with `null`.
const localPathRead = (node: Node): ValueResult | null => {
	const path = chainPath(node);
	const root = nameRootOf(node);
	if (!path || !root) return null;
	const value = pathValueOf(initializerOf(root), path.slice(1), new Set());

	return value === null ? null : oneValue(value);
};

// Dynamic indexing: `spec.zIndex[$zIndex]` has no static key, so EVERY member of
// the indexed object is a possible reading. Enumerating them is the reading; a
// static-string key is a plain path and is handled by `chainPath`.
// eslint-disable-next-line md-code-utils/utils-uniqueness -- reads a member index, not a write
const indexedPathRead = (node: Node, scope: Scope): ValueResult | null => {
	if (!Node.isElementAccessExpression(node)) return null;
	const argument = node.getArgumentExpression();
	if (!argument || Node.isStringLiteral(argument) || Node.isNumericLiteral(argument)) return null;
	const path = chainPath(unwrap(node.getExpression()));
	if (!path) return null;
	const readings = objectMemberValues(path, scope);
	if (!readings.length) return noValue({ kind: "index-unreadable", text: firstLine(node.getText()) });

	return { values: readings, problems: [] };
};

// Is this name bound at runtime — a parameter, a destructured prop — rather than
// a value the file declares? A styled interpolation hands such names; what they
// hold is the runtime's business.
const runtimeBound = (identifier: Node): boolean =>
	Boolean(identifier.getSymbol()?.getDeclarations()?.some((declaration) => Node.isParameterDeclaration(declaration) || Node.isBindingElement(declaration)));

// A local name whose initializer computes a value (`encodeURIComponent(x).replace(…)`)
// is runtime data too: the resolver cannot fold a call, but it is not an error.
// eslint-disable-next-line md-code-utils/utils-uniqueness -- a shape probe, not a mutability check
const computedLocal = (identifier: Node): boolean => {
	if (!Node.isIdentifier(identifier)) return false;
	const initializer = initializerOf(identifier);
	if (!initializer) return false;
	const node = unwrap(initializer);

	return !(Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node) || Node.isNumericLiteral(node) || Node.isObjectLiteralExpression(node) || Node.isArrayLiteralExpression(node) || Node.isArrowFunction(node) || Node.isFunctionExpression(node) || Node.isClassExpression(node));
};

// A value only the runtime knows: a bare prop (`${$percentage}`), a chain rooted
// at a transient prop (`$colsRatio[…].map(…)`), or a locally computed name.
const isDynamicNode = (node: Node): boolean => {
	const current = unwrap(node);
	if (Node.isIdentifier(current)) return runtimeBound(current) || computedLocal(current);
	const root = rootIdentifierOf(current);

	return Node.isIdentifier(root) && (root.getText().startsWith("$") || computedLocal(root));
};

// The named readings in priority order: a map's own variable
// (`.map((col) => `${col}`)`), a path into an object, then a local value. Null
// when the node names none of them.
const namedPathRead = (node: Node, scope: Scope, bindings: Bindings): ValueResult | null => {
	const path = chainPath(node);
	if (!path) return null;
	if (path.length === 1 && bindings.has(path[0])) return oneValue(bindings.get(path[0]) ?? "");
	const read = pathReadings(path, scope);
	if (read) return absentResult(read);

	return localPathRead(node);
};

const pathValue = (node: Node, scope: Scope, bindings: Bindings): ValueResult => {
	const named = namedPathRead(node, scope, bindings);
	if (named) return named;
	const indexed = indexedPathRead(node, scope);
	if (indexed) return indexed;
	if (isDynamicNode(node)) return dynamicValue();
	if (Node.isCallExpression(node) || Node.isNewExpression(node)) return noValue({ kind: "call", text: firstLine(node.getText()) });

	return noValue({ kind: "unresolved-expr", text: firstLine(node.getText()) });
};

export { pathValue };
