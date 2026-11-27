"use strict";

// An expression whose meaning is a nested STYLE BLOCK rather than a value, and
// the folding of a function-valued expression to its return value. The check
// follows the SAME names the value resolver follows: a tagged template is a
// block; a name is whatever its initializer is; a short-circuit/conditional whose
// arm is a block is a block. A plain template literal is a VALUE (a media query,
// a concatenation), never a block.

import { Node, type Block } from "ts-morph";
import {
	chainPath,
	initializerOf,
	rootIdentifierOf,
	unwrap,
} from "@md-code/follow-architecture/css/value/object/node.js";
import { noValue, type Bindings, type ValueResult } from "@md-code/follow-architecture/css/value/pieces.js";
import type { Scope } from "@md-code/follow-architecture/css/value/scope.js";
import { expressionValue } from "./index";

const firstReturnExpression = (body: Block): Node | undefined => {
	const statement = body.getStatements().find((candidate) => Node.isReturnStatement(candidate));
	if (!statement || !Node.isReturnStatement(statement)) return undefined;

	return statement.getExpression() ?? undefined;
};

// A function body that returns a template BLOCK is not a value — its
// declarations are read as a template of their own, not guessed.
const blockValue = (body: Block, scope: Scope, bindings: Bindings): ValueResult => {
	const expression = firstReturnExpression(body);
	if (!expression) return noValue({ kind: "no-return" });
	if (Node.isTemplateExpression(expression) || Node.isNoSubstitutionTemplateLiteral(expression))
		return noValue({ kind: "template-block" });

	return expressionValue(expression, scope, bindings);
};

// The body of a function-like expression, if it has one.
const bodyOf = (node: Node): Node | null => {
	if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) return node.getBody();

	return null;
};

// A function expression used in value position: its return value is the value.
const functionValue = (node: Node, scope: Scope, bindings: Bindings): ValueResult => {
	const body = bodyOf(node);
	if (!body) return noValue({ kind: "not-a-value" });
	if (Node.isBlock(body)) return blockValue(body, scope, bindings);

	return expressionValue(body, scope, bindings);
};

const DIRECTIVE_OPERATORS = new Set(["&&", "||", "??"]);

// The identifier a member chain starts from, when the whole chain is a static
// path (`sizes.desktop.width` → `sizes`); otherwise there is no name to follow.
const nameRootOf = (node: Node): Node | null => {
	const path = chainPath(node);
	const root = rootIdentifierOf(node);

	return path && Node.isIdentifier(root) ? root : null;
};

const directiveOfFunction = (node: Node, seen: Set<Node>): boolean => {
	const body = Node.isArrowFunction(node) || Node.isFunctionExpression(node) ? node.getBody() : null;

	return body === null ? false : !Node.isBlock(body) && isDirective(body, seen);
};

const directiveOfBinary = (node: Node, seen: Set<Node>): boolean => {
	if (!Node.isBinaryExpression(node) || !DIRECTIVE_OPERATORS.has(node.getOperatorToken().getText())) return false;

	return isDirective(node.getLeft(), seen) || isDirective(node.getRight(), seen);
};

const directiveOfConditional = (node: Node, seen: Set<Node>): boolean =>
	Node.isConditionalExpression(node) &&
	(isDirective(node.getWhenTrue(), seen) || isDirective(node.getWhenFalse(), seen));

const directiveOfName = (node: Node, seen: Set<Node>): boolean => {
	const root = nameRootOf(node);
	const initializer = root === null ? null : initializerOf(root);

	return initializer !== null && isDirective(initializer, seen);
};

// Which reader answers which node kind. A tagged template is the block itself;
// the others either contain one or name one.
const DIRECTIVE_READERS: ReadonlyMap<string, (node: Node, seen: Set<Node>) => boolean> = new Map([
	["TaggedTemplateExpression", () => true],
	["ArrowFunction", directiveOfFunction],
	["FunctionExpression", directiveOfFunction],
	["BinaryExpression", directiveOfBinary],
	["ConditionalExpression", directiveOfConditional],
	["Identifier", directiveOfName],
	["PropertyAccessExpression", directiveOfName],
	["ElementAccessExpression", directiveOfName],
]);

const isDirective = (node: Node, seen: Set<Node> = new Set()): boolean => {
	const current = unwrap(node);
	if (seen.has(current)) return false;
	const reader = DIRECTIVE_READERS.get(current.getKindName());

	return reader ? reader(current, new Set([...seen, current])) : false;
};

export { isDirective, nameRootOf, functionValue, blockValue, firstReturnExpression };
