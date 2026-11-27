"use strict";

// ARITHMETIC reads: `a + b` (strings concatenate, two numbers add), `a - b`,
// `a * b`, `a / b` (numbers only), and the dispatch to the logical operators
// before the arithmetic ones. Anything else is not folded — it is reported.

import { Node } from "ts-morph";
import { logicalValue } from "./conditional";
import { expressionValue } from "./index";
import {
	noValue,
	type ObjectReading,
	type Bindings,
	type ValueResult,
} from "@md-code/follow-architecture/css/value/pieces.js";
import type { Scope } from "@md-code/follow-architecture/css/value/scope.js";
import { firstLine } from "@md-code/follow-architecture/utils/text.js";

// Folding arithmetic over readings. `+` concatenates (or adds two numbers); the
// arithmetic operators fold two NUMBERS only (a rhythm is `origin * 2`). The
// operator table is the one place the operators are named; anything not in it is
// handled by `sumOrConcat` (for `+`) or is a guess, so the caller reports it.
const ARITHMETIC = new Map<string, (left: number, right: number) => number>([
	["-", (left, right) => left - right],
	["*", (left, right) => left * right],
	["/", (left, right) => left / right],
]);

// Two numeric spellings add; anything else is a concatenation (`` `${n}` + "px" ``).
const sumOrConcat = (a: string, b: string): string => {
	const numeric = a.trim() !== "" && b.trim() !== "" && Number.isFinite(Number(a)) && Number.isFinite(Number(b));

	return numeric ? String(Number(a) + Number(b)) : a + b;
};

// The numeric result of `a <op> b` over two readings, or null when either side
// is not a number (a string `+` is concatenation, not arithmetic).
const numericReading = (
	left: ObjectReading,
	right: ObjectReading,
	combineNumbers: (a: number, b: number) => number,
): ObjectReading | null => {
	const a = Number(left.text.trim());
	const b = Number(right.text.trim());
	if (left.text.trim() === "" || right.text.trim() === "" || !Number.isFinite(a) || !Number.isFinite(b)) return null;

	return {
		text: String(combineNumbers(a, b)),
		origin: left.origin ?? right.origin,
		dynamic: left.dynamic || right.dynamic,
	};
};

// The readings `a <op> b` reaches, from the readings each side produced. Null
// when no pair of readings can be combined.
const arithmeticValues = (
	op: string,
	left: readonly ObjectReading[],
	right: readonly ObjectReading[],
): ObjectReading[] | null => {
	const combineNumbers = ARITHMETIC.get(op);
	const values = left.flatMap((a) =>
		right.flatMap((b): ObjectReading[] => {
			if (!combineNumbers)
				return [{ text: sumOrConcat(a.text, b.text), origin: a.origin ?? b.origin, dynamic: a.dynamic || b.dynamic }];
			const numeric = numericReading(a, b, combineNumbers);

			return numeric ? [numeric] : [];
		}),
	);

	return values.length ? values : null;
};

// `a + b`: strings concatenate, two numbers add. Anything else is a guess, so it
// is reported instead.
const binaryValue = (node: Node, scope: Scope, bindings: Bindings): ValueResult => {
	if (!Node.isBinaryExpression(node)) return noValue({ kind: "unresolved-expr", text: firstLine(node.getText()) });
	const op = node.getOperatorToken().getText();
	const logical = logicalValue(op, node, scope, bindings);
	if (logical) return logical;
	if (op !== "+" && !ARITHMETIC.has(op)) return noValue({ kind: "unresolved-expr", text: firstLine(node.getText()) });
	const left = expressionValue(node.getLeft(), scope, bindings);
	const right = expressionValue(node.getRight(), scope, bindings);
	if (left.problems.length || right.problems.length)
		return { values: [], problems: [...left.problems, ...right.problems] };
	const values = arithmeticValues(op, left.values, right.values);
	if (!values) return noValue({ kind: "unresolved-expr", text: firstLine(node.getText()) });

	return { values, problems: [], dynamic: values.some((value) => value.dynamic) ? true : undefined };
};

export { binaryValue, arithmeticValues, ARITHMETIC };
