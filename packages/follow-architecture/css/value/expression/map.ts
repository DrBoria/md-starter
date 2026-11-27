"use strict";

// COLLECTION reads: `.map(cb)` over a static array literal enumerates one answer
// per element; over a DYNAMIC collection it folds the callback once with a
// placeholder element — the SHAPE it produces (`1fr`, `1%`, `url(1)`) is what the
// grammar checks. `.map(cb).join(sep)` joins the readings by a literal separator.

import { Node } from "ts-morph";
import { expressionValue } from "./index";
import { firstReturnExpression } from "./block";
import { initializerOf, literalTextOf, unwrap } from "@md-code/follow-architecture/css/value/object/node.js";
import {
	DYNAMIC_PLACEHOLDER,
	dynamicValue,
	noValue,
	type Bindings,
	type ValueResult,
} from "@md-code/follow-architecture/css/value/pieces.js";
import type { Scope } from "@md-code/follow-architecture/css/value/scope.js";

// The elements of a static array literal, or null. A `const` naming one is
// followed to its initializer; anything runtime (a prop array) is null.
const staticElements = (node: Node): string[] | null => {
	const current = unwrap(node);
	if (Node.isArrayLiteralExpression(current)) {
		const values = current.getElements().map((element) => literalTextOf(element));

		return values.every((value): value is string => value !== null) ? values : null;
	}
	if (Node.isIdentifier(current)) {
		const initializer = initializerOf(current);

		return initializer ? staticElements(initializer) : null;
	}

	return null;
};

// The fixed inputs of one `.map(...)` fold: the callback, its parameter, and the
// scope/bindings its body is folded in. One bag so the helpers stay ≤2 params.
type MapFold = { callback: Node; paramName: string; scope: Scope; bindings: Bindings };

// One map callback's reading for one element: the callback is folded with its
// parameter bound to the element's text.
const callbackValue = (fold: MapFold, element: string): ValueResult => {
	const { callback, paramName, scope, bindings } = fold;
	const body = Node.isArrowFunction(callback) || Node.isFunctionExpression(callback) ? callback.getBody() : null;
	if (!body) return noValue({ kind: "no-callback-body" });
	const next = new Map(bindings);
	next.set(paramName, element);
	if (Node.isBlock(body)) {
		const returned = firstReturnExpression(body);

		return returned ? expressionValue(returned, scope, next) : noValue({ kind: "no-callback-return" });
	}

	return expressionValue(body, scope, next);
};

// A map over a DYNAMIC collection (`$colsRatio.map((col) => `${col}`)`): the
// elements are runtime values, so the callback is folded once with a placeholder
// element — the SHAPE it produces is what the grammar checks.
const dynamicMapValue = (fold: MapFold): ValueResult => {
	const shaped = callbackValue(fold, DYNAMIC_PLACEHOLDER);
	if (!shaped.values.length) return dynamicValue();

	return { values: shaped.values.map((value) => ({ ...value, dynamic: true })), problems: [], dynamic: true };
};

// A map over a static array: the callback is folded once per element, and the
// readings are unioned.
const staticMapValue = (fold: MapFold, elements: string[]): ValueResult => {
	const out: ValueResult = { values: [], problems: [] };
	for (const element of elements) {
		const reading = callbackValue(fold, element);
		out.values.push(...reading.values);
		out.problems.push(...reading.problems);
	}
	out.dynamic = out.values.some((value) => value.dynamic) ? true : undefined;

	return out;
};

const mapValues = (node: Node, scope: Scope, bindings: Bindings): ValueResult | null => {
	const call = unwrap(node);
	if (!Node.isCallExpression(call)) return null;
	const callee = unwrap(call.getExpression());
	if (!Node.isPropertyAccessExpression(callee) || callee.getName() !== "map") return null;
	const callback = call.getArguments()[0];
	if (!callback || !(Node.isArrowFunction(callback) || Node.isFunctionExpression(callback))) return null;
	const paramName = callback.getParameters()[0]?.getName();
	if (!paramName) return null;
	const elements = staticElements(callee.getExpression());
	const fold: MapFold = { callback, paramName, scope, bindings };

	return elements ? staticMapValue(fold, elements) : dynamicMapValue(fold);
};

// The joined text of a mapped value, or null when the separator is unreadable or
// the readings carry object labels (the literals disagree on the sequence).
const joinedText = (mapped: ValueResult, call: Node): string | null => {
	if (!Node.isCallExpression(call) || mapped.values.some((value) => value.origin !== null)) return null;
	const separator = call.getArguments()[0];
	const text = separator ? literalTextOf(separator) : null;
	if (separator && text === null) return null;

	return mapped.values.map((value) => value.text).join(text ?? ",");
};

// `.map(cb).join(sep)` over a static array literal → the readings joined by the
// literal separator. Object-labelled readings cannot be joined into one text, so
// that shape stays unresolved.
const joinValue = (node: Node, scope: Scope, bindings: Bindings): ValueResult | null => {
	const call = unwrap(node);
	if (!Node.isCallExpression(call)) return null;
	const callee = unwrap(call.getExpression());
	if (!Node.isPropertyAccessExpression(callee) || callee.getName() !== "join") return null;
	const mapped = mapValues(callee.getExpression(), scope, bindings);
	if (!mapped) return null;
	if (mapped.problems.length || !mapped.values.length)
		return { values: [], problems: mapped.problems.length ? mapped.problems : [{ kind: "empty-map" }] };
	const text = joinedText(mapped, call);
	if (text === null) return null;

	return { values: [{ text, origin: null, dynamic: mapped.dynamic }], problems: [], dynamic: mapped.dynamic };
};

export { mapValues, joinValue, staticElements };
