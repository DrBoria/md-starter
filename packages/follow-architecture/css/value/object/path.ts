"use strict";

// THE PATH WALK: the literal at the bottom of a member path, read out of the
// project's object literals. An expression writes `spec.colors.section` — that is
// a PATH, and the value at the bottom is whatever literal the project declared
// there. Nothing here knows which object is "the palette": the path is matched
// against every object literal the scope carries, and the literals that match are
// the variants.
//
// A leaf is not always a literal — it may compute (`basicOffset * 2`) or point at
// another path (`height: screens.tabletHeight`) — so those shapes are folded to
// the literal they reach. A visited set makes a cyclic literal terminate instead
// of overflow.

import { Node, type ObjectLiteralExpression } from "ts-morph";
import { SK } from "@md-code/follow-architecture/entities/ast/tree.js";
import { chainPath, initializerOf, keyOf, literalTextOf, rootIdentifierOf, unwrap } from "./node";
import type { Scope, ObjectLiteral } from "@md-code/follow-architecture/css/value/scope.js";
import type { ObjectReading, ObjectRead } from "@md-code/follow-architecture/css/value/pieces.js";

// Two numeric arrays are folded by the operator table below; anything not in it
// is left to the walkers.
const ARITHMETIC: ReadonlyMap<string, (left: number, right: number) => number> = new Map([
	["+", (left, right) => left + right],
	["-", (left, right) => left - right],
	["*", (left, right) => left * right],
	["/", (left, right) => left / right],
]);

// One arithmetic operand as a number, or null when it is not numeric.
const numericOperand = (node: Node, seen: Set<Node>): number | null => {
	const text = valueTextOf(node, seen);
	const value = text === null ? Number.NaN : Number(text);

	return Number.isFinite(value) ? value : null;
};

const combineOperands = (
	combine: (left: number, right: number) => number,
	binary: Node,
	seen: Set<Node>,
): string | null => {
	if (!Node.isBinaryExpression(binary)) return null;
	const left = numericOperand(binary.getLeft(), seen);
	const right = numericOperand(binary.getRight(), seen);
	if (left === null || right === null) return null;
	const result = combine(left, right);

	return Number.isFinite(result) ? String(result) : null;
};

const arithmeticTextOf = (current: Node, seen: Set<Node>): string | null => {
	if (Node.isPrefixUnaryExpression(current) && current.getOperatorToken() === SK.MinusToken) {
		const operand = numericOperand(current.getOperand(), seen);

		return operand === null ? null : String(-operand);
	}
	if (!Node.isBinaryExpression(current)) return null;
	const combine = ARITHMETIC.get(current.getOperatorToken().getText());

	return combine ? combineOperands(combine, current, seen) : null;
};

// A chain whose head is a name (`sizes: baseScale.font.sizes`): follow the name
// to its initializer, then walk the rest of the chain plus the remaining path.
const chainedValueOf = (node: Node, path: readonly string[], seen: Set<Node>): string | null => {
	if (Node.isIdentifier(node)) return pathValueOf(initializerOf(node), path, new Set([...seen, node]));
	if (!Node.isPropertyAccessExpression(node) && !Node.isElementAccessExpression(node)) return null;
	const rest = chainPath(node);
	const root = rootIdentifierOf(node);
	if (!rest || !Node.isIdentifier(root)) return null;

	return pathValueOf(initializerOf(root), [...rest.slice(1), ...path], new Set([...seen, node]));
};

// The text a node stands for: a literal, an arithmetic fold, or a path through a
// local object.
const valueTextOf = (node: Node, seen: Set<Node>): string | null => {
	const current = unwrap(node);
	const literal = literalTextOf(current);
	if (literal !== null) return literal;
	const arithmetic = arithmeticTextOf(current, seen);

	return arithmetic === null ? chainedValueOf(current, [], seen) : arithmetic;
};

// A leaf is not always a literal: a value may compute it or point at another
// object's member, so both shapes are folded here.
const leafValueOf = (node: Node, seen: Set<Node>): string | null => valueTextOf(node, seen);

// One property of an object literal, matched against the path's head. A spread
// is not a named property: it is followed and the SAME path is searched there
// (`{...base, colors}` keeps the base's values).
const propertyValueOf = (property: Node, path: readonly string[], seen: Set<Node>): string | null => {
	if (Node.isPropertyAssignment(property) && keyOf(property.getName()) === path[0])
		return pathValueOf(property.getInitializer(), path.slice(1), seen);
	if (Node.isShorthandPropertyAssignment(property) && keyOf(property.getName()) === path[0])
		return pathValueOf(property.getNameNode(), path.slice(1), seen);
	if (Node.isSpreadAssignment(property)) return pathValueOf(property.getExpression(), path, seen);

	return null;
};

const objectValueOf = (literal: ObjectLiteralExpression, path: readonly string[], seen: Set<Node>): string | null => {
	for (const property of literal.getProperties()) {
		const found = propertyValueOf(property, path, new Set([...seen, property]));
		if (found !== null) return found;
	}

	return null;
};

// One way to read a node at a path. The readers are chosen by the node's shape
// and by whether a path remains; `pathValueOf` itself only unwraps and guards.
type PathReader = (node: Node, path: readonly string[], seen: Set<Node>) => string | null;

const leafReader: PathReader = (node, _path, seen) => leafValueOf(node, seen);

const objectReader: PathReader = (node, path, seen) =>
	Node.isObjectLiteralExpression(node) ? objectValueOf(node, path, seen) : null;

const chainReader: PathReader = (node, path, seen) => chainedValueOf(node, path, seen);

const readerFor = (node: Node, path: readonly string[]): PathReader => {
	if (path.length === 0) return leafReader;
	if (Node.isObjectLiteralExpression(node)) return objectReader;

	return chainReader;
};

// Walk an object literal by a property path and read the literal at the bottom.
// A visited set makes a cyclic literal terminate instead of overflow.
const pathValueOf = (node: Node | null | undefined, path: readonly string[], seen: Set<Node>): string | null => {
	if (!node) return null;
	const current = unwrap(node);
	if (seen.has(current)) return null;

	return readerFor(current, path)(current, path, new Set([...seen, current]));
};

// A path is resolved by SUFFIX, longest first: `p.design.colors.section` has the
// suffix `colors.section`, and `design.colors.section` has the same one. The
// object literal is not named — whichever suffix the literals actually carry is
// the path. Every literal is asked: those that carry the path supply a reading,
// those that do not are reported `absent` (so a fixed path missing in one variant
// blames that literal).
const pathReadings = (path: readonly string[], scope: Scope): ObjectRead | null => {
	for (let start = 0; start < path.length; start += 1) {
		const suffix = path.slice(start);
		const hits = scope.objects.map((object: ObjectLiteral) => ({
			name: object.name,
			value: pathValueOf(object.node, suffix, new Set()),
		}));
		const present = hits.filter((hit): hit is { name: string; value: string } => hit.value !== null);
		if (!present.length) continue;
		const absent = hits.filter((hit) => hit.value === null).map((hit) => hit.name);
		const distinct = [...new Map(present.map((hit) => [hit.value, hit])).values()];

		return {
			readings: distinct.map((hit) => ({ text: hit.value, origin: distinct.length > 1 ? hit.name : null })),
			absent,
		};
	}

	return null;
};

export {
	unwrap,
	valueTextOf,
	leafValueOf,
	pathValueOf,
	pathReadings,
	initializerOf,
	chainPath,
	rootIdentifierOf,
	literalTextOf,
	keyOf,
};
export type { ObjectReading };
