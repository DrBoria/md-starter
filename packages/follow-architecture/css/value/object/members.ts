"use strict";

// DYNAMIC INDEXING over an object literal's members. A key that is not a literal
// (`spec.zIndex[$zIndex]`) has no single reading, so EVERY member value is a
// possible one — the enumeration is the reading, not a guess. An object literal
// at the bottom of a path is found the same suffix-tolerant way as a leaf, but
// stops at the OBJECT; then its member leaves are collected, spreads followed.

import { Node, type ObjectLiteralExpression } from "ts-morph";
import { chainPath, initializerOf, keyOf, rootIdentifierOf, unwrap } from "./node";
import { valueTextOf } from "./path";
import type { Scope, ObjectLiteral } from "../scope";
import type { ObjectReading } from "../pieces";

const atLeaf = (node: Node): ObjectLiteralExpression | null => (Node.isObjectLiteralExpression(node) ? node : null);

// A property of an object literal matched against the path head: a named property
// continues the path, a spread searches the SAME path in the spread value.
const withinLiteral = (node: Node, path: readonly string[], seen: Set<Node>): ObjectLiteralExpression | null => {
	if (!Node.isObjectLiteralExpression(node)) return null;
	for (const property of node.getProperties()) {
		if (Node.isPropertyAssignment(property) && keyOf(property.getName()) === path[0]) return objectLiteralAt(property.getInitializer(), path.slice(1), seen);
		if (Node.isSpreadAssignment(property)) {
			const found = objectLiteralAt(property.getExpression(), path, seen);
			if (found) return found;
		}
	}

	return null;
};

const viaName = (node: Node, path: readonly string[], seen: Set<Node>): ObjectLiteralExpression | null => objectLiteralAt(initializerOf(node), path, seen);

const viaChain = (node: Node, path: readonly string[], seen: Set<Node>): ObjectLiteralExpression | null => {
	const rest = chainPath(node);
	const root = rootIdentifierOf(node);
	if (!rest || !Node.isIdentifier(root)) return null;

	return objectLiteralAt(initializerOf(root), [...rest.slice(1), ...path], seen);
};

// Which reader answers which node shape, mirroring the leaf walk in `./path`.
type LiteralReader = (node: Node, path: readonly string[], seen: Set<Node>) => ObjectLiteralExpression | null;

const readerForLiteral = (node: Node, path: readonly string[]): LiteralReader => {
	if (path.length === 0) return atLeaf;
	if (Node.isObjectLiteralExpression(node)) return withinLiteral;
	if (Node.isIdentifier(node)) return viaName;
	if (Node.isPropertyAccessExpression(node) || Node.isElementAccessExpression(node)) return viaChain;

	return () => null;
};

// The object literal at the bottom of a path, or null. A visited set makes a
// cyclic literal terminate.
// eslint-disable-next-line md-code-utils/utils-uniqueness -- walks an object literal by property path; `returnTypeOf` resolves a call's declared type via the checker
const objectLiteralAt = (node: Node | null | undefined, path: readonly string[], seen: Set<Node>): ObjectLiteralExpression | null => {
	if (!node) return null;
	const current = unwrap(node);
	if (seen.has(current)) return null;

	return readerForLiteral(current, path)(current, path, new Set([...seen, current]));
};

// Every leaf value a literal's own members spell, spreads followed. A member that
// is itself an object is not a value: dynamic indexing enumerates the VALUES a
// reading can land on, and an object is a shape, not a CSS reading.
const memberLeavesOf = (literal: ObjectLiteralExpression, seen: Set<Node>): string[] => {
	const values: string[] = [];
	for (const property of literal.getProperties()) {
		if (Node.isPropertyAssignment(property)) {
			const value = valueTextOf(property.getInitializer(), new Set([...seen, property]));
			if (value !== null) values.push(value);
			continue;
		}
		if (Node.isShorthandPropertyAssignment(property)) {
			const value = valueTextOf(property.getNameNode(), new Set([...seen, property]));
			if (value !== null) values.push(value);
			continue;
		}
		if (Node.isSpreadAssignment(property)) {
			const spread = unwrap(property.getExpression());
			if (Node.isObjectLiteralExpression(spread)) values.push(...memberLeavesOf(spread, new Set([...seen, property])));
		}
	}

	return [...new Set(values)];
};

// Every member VALUE of the object literal at `path`, per object literal. The
// literals are labelled only when they DISAGREE (the same rule as `pathReadings`).
const objectMemberValues = (path: readonly string[], scope: Scope): ObjectReading[] => {
	for (let start = 0; start < path.length; start += 1) {
		const suffix = path.slice(start);
		const hits = scope.objects.map((object: ObjectLiteral) => {
			const literal = objectLiteralAt(object.node, suffix, new Set());

			return { name: object.name, values: literal ? memberLeavesOf(literal, new Set()) : [] };
		});
		const present = hits.filter((hit) => hit.values.length);
		if (!present.length) continue;
		const label = present.length > 1;

		return present.flatMap((hit) => hit.values.map((value) => ({ text: value, origin: label ? hit.name : null })));
	}

	return [];
};

export { objectLiteralAt, memberLeavesOf, objectMemberValues };
