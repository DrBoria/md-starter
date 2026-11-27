"use strict";

// ONE TypeScript expression, folded to concrete text. A template may quote a
// path into an object, a local `const`, a literal, a template of its own, a
// string concatenation — each is read the same way: the concrete value, or the
// reason it has none. A call is never guessed.
//
// An expression may also BRANCH: a conditional, a logical chain, arithmetic, or
// a `.map(...)` over a static array. Every reachable leaf is ENUMERATED — the
// branch chosen at runtime is not the resolver's business, so all of them are
// readings. The branch kinds live beside this file (`./conditional`,
// `./arithmetic`, `./map`, `./block`); this module is the dispatch between them.

import { Node } from "ts-morph";
import { isDirective, functionValue } from "./block";
import { conditionalValue } from "./conditional";
import { binaryValue } from "./arithmetic";
import { mapValues, joinValue } from "./map";
import { pathValue } from "@md-code/follow-architecture/css/value/object/index.js";
import { literalTextOf, unwrap } from "@md-code/follow-architecture/css/value/object/node.js";
import {
	NO_BINDINGS,
	oneValue,
	noValue,
	blockResult,
	type Bindings,
	type ObjectReading,
	type ValueResult,
} from "@md-code/follow-architecture/css/value/pieces.js";
import type { Scope } from "@md-code/follow-architecture/css/value/scope.js";
import { firstLine } from "@md-code/follow-architecture/utils/text.js";

// Fold a template literal that is itself an expression (`` `${n}px` ``): every
// quoted expression is resolved, then the values are concatenated. A span that
// resolves through several readings multiplies the readings; a span that resolves
// to nothing fails the whole template (a composition needs every part).
const templateExpressionValue = (node: Node, scope: Scope, bindings: Bindings): ValueResult => {
	if (!Node.isTemplateExpression(node)) return noValue({ kind: "unresolved-expr", text: firstLine(node.getText()) });
	let values: ObjectReading[] = [{ text: node.getHead().getLiteralText(), origin: null }];
	const problems = [];
	for (const span of node.getTemplateSpans()) {
		const reading = expressionValue(span.getExpression(), scope, bindings);
		if (!reading.values.length)
			return noValue(
				reading.problems[0] ?? { kind: "unresolved-expr", text: firstLine(span.getExpression().getText()) },
			);
		problems.push(...reading.problems);
		const literal = span.getLiteral().getLiteralText();
		values = values.flatMap((left) =>
			reading.values.map((right) => ({
				text: left.text + right.text + literal,
				origin: left.origin ?? right.origin,
				dynamic: left.dynamic || right.dynamic,
			})),
		);
	}

	return { values, problems, dynamic: values.some((value) => value.dynamic) ? true : undefined };
};

// The branch/collection shapes, tried before the plain path walk: a conditional,
// logical or arithmetic expression, a template literal, or a `.map`/`.join`
// collection. Null when the node names none of them.
const branchValue = (node: Node, scope: Scope, bindings: Bindings): ValueResult | null => {
	if (Node.isConditionalExpression(node)) return conditionalValue(node, scope, bindings);
	if (Node.isBinaryExpression(node)) return binaryValue(node, scope, bindings);
	if (Node.isTemplateExpression(node)) return templateExpressionValue(node, scope, bindings);

	return mapValues(node, scope, bindings) ?? joinValue(node, scope, bindings);
};

// One expression, folded to concrete text. A nested block is answered as such; a
// function-valued expression by its return value; a literal as itself; otherwise
// the branch shapes (conditional, logical, arithmetic, map/join) are enumerated
// before the plain path walk.
const expressionValue = (node: Node, scope: Scope, bindings: Bindings = NO_BINDINGS): ValueResult => {
	const current = unwrap(node);
	if (isDirective(current)) return blockResult();
	if (Node.isArrowFunction(current) || Node.isFunctionExpression(current))
		return functionValue(current, scope, bindings);
	const literal = literalTextOf(current);
	if (literal !== null) return oneValue(literal);

	return branchValue(current, scope, bindings) ?? pathValue(current, scope, bindings);
};

export { expressionValue };
