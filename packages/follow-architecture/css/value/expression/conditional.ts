"use strict";

// CONDITIONAL reads: `cond ? a : b` (both arms reachable, enumerated) and the
// logical chain (`a && b`, `a ?? b`, `a || b`). The condition is runtime data and
// is not evaluated — only the consequences are read.

import { Node, type ConditionalExpression } from "ts-morph";
import { expressionValue } from "./index";
import { combine, type Bindings, type ValueResult } from "@md-code/follow-architecture/css/value/pieces.js";
import type { Scope } from "@md-code/follow-architecture/css/value/scope.js";

// `a ?? b` / `a || b`: the LEFT reading wins when it reaches anything; only an
// unreadable or empty left falls through to the right. A fallback COVERS the
// object literals the left branch is `absent` in (a missing key falls back to the
// zone), so the absent list is dropped here — never reported as an incomplete
// literal when the fallback paints it.
const fallbackValue = (left: Node, right: Node, scope: Scope, bindings: Bindings): ValueResult => {
	const first = expressionValue(left, scope, bindings);
	// A dynamic left is not a reading to keep (its placeholder is a shape, not a
	// value): the fallback is still read, and the dynamic arm stays beside it.
	if (first.dynamic) return combine(expressionValue(right, scope, bindings), first);
	if (first.values.length) return { values: first.values, problems: [], absent: first.absent };

	return expressionValue(right, scope, bindings);
};

// `a && b`: the RIGHT side when `a` is a readable value (both readings possible),
// or the right side alone when `a` is the runtime condition (`$x && spec.color`
// — `$x` picks whether a colour is painted, it is not the colour).
const andValue = (left: Node, right: Node, scope: Scope, bindings: Bindings): ValueResult => {
	const first = expressionValue(left, scope, bindings);
	const second = expressionValue(right, scope, bindings);
	if (first.values.length)
		return { values: [...first.values, ...second.values], problems: second.problems, absent: first.absent };

	return second;
};

// `cond ? a : b` — BOTH arms are reachable, so both are enumerated (recursively:
// nested conditionals flatten into their leaves). The condition is runtime and is
// not evaluated; only its consequences are read.
const conditionalValue = (node: ConditionalExpression, scope: Scope, bindings: Bindings): ValueResult =>
	combine(expressionValue(node.getWhenTrue(), scope, bindings), expressionValue(node.getWhenFalse(), scope, bindings));

// The logical operators, whose arms are alternatives: a fallback covers the
// objects its left arm is absent in, `&&` reads both sides' values.
const logicalValue = (op: string, node: Node, scope: Scope, bindings: Bindings): ValueResult | null => {
	if (!Node.isBinaryExpression(node)) return null;
	if (op === "??" || op === "||") return fallbackValue(node.getLeft(), node.getRight(), scope, bindings);
	if (op === "&&") return andValue(node.getLeft(), node.getRight(), scope, bindings);

	return null;
};

export { conditionalValue, fallbackValue, andValue, logicalValue };
