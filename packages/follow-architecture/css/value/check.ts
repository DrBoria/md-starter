"use strict";

// THE SYNTAX VERDICT on one concrete value, as STRUCTURED facts — never a
// sentence — together with the TYPED view of the grammar it asks. css-tree ships
// no declarations, so its surface is modelled here once (the value grammar:
// `parse`, `walk`, `generate`, and the property/type dictionaries); the verdict
// below is the one reading every value resolver asks for.
//
// css-tree owns the property grammar and the math-function grammar; the one gap
// its property matcher leaves is that it accepts a broken math function
// (`calc(2+)`, `min()`, `clamp(1px)`) — it parses `calc()` lazily and never looks
// inside. So every MATH function call is walked and matched against the grammar
// of its own function type (`calc()`, `min()`, `max()`, `clamp()`, … — whatever
// css-tree defines as a math function), and only then is the whole value matched
// against the property.
//
// A problem carries a KIND and a SPAN into the value; the report layer composes
// the sentence. An unknown property, or a custom property, has no property
// verdict: `valid: null` (custom: `true`) says "not checkable", which is
// different from "wrong".

import { createRequire } from "node:module";
import { firstLine } from "../../utils/text";
import type { Span } from "./pieces";

// A node's position in the source, when parsed with `positions: true`. The
// offsets are what a problem's SPAN is built from — the exact `calc(…)` or the
// token the grammar rejected.
interface CssLocation {
	start: { offset: number; line: number; column: number };
	end: { offset: number; line: number; column: number };
}

// One node of a parsed value. Which fields are present depends on `type`.
interface CssNode {
	type: string;
	// `Function` / `Identifier` carry a name.
	name?: string;
	// `Hash` / `Dimension` / `Number` carry a value.
	value?: string;
	// `Dimension` / `Percentage` carry a unit.
	unit?: string | null;
	// Structure nodes (`Value`, a call's arguments) carry children.
	children?: { first: CssNode | null; forEach: (visit: (node: CssNode) => void) => void } | null;
	// Present when parsed with `positions: true`.
	loc?: CssLocation | null;
}

// The error a matcher returns when a value does not fit a grammar. `offset` is
// where the match failed; `mismatchOffset`/`mismatchLength` bound the offending
// token when the grammar can point at one.
interface MatchError {
	message?: string;
	rawMessage?: string;
	offset?: number;
	mismatchOffset?: number;
	mismatchLength?: number;
}

// One node of a grammar SYNTAX tree (what a type name expands to). Only the
// shape the math-function detector walks is modelled: a type reference (its
// `name`), a list of `terms`, and single `term`/`syntax` children.
// eslint-disable-next-line md-code-entities/entities-uniqueness -- a grammar node, not the wrapper that holds it
interface TypeSyntaxNode {
	type?: string;
	name?: string;
	terms?: readonly TypeSyntaxNode[];
	term?: TypeSyntaxNode;
	syntax?: TypeSyntaxNode;
}

// One entry of the grammar's type dictionary: its name and the syntax tree its
// name expands to (walked to recognise a MATH function without a list).
// eslint-disable-next-line md-code-entities/entities-uniqueness -- a named wrapper, not the same entity as the node
interface TypeDefinition {
	name: string;
	syntax: TypeSyntaxNode;
}

// The result of `property(raw)`: a custom property, or a named one.
interface PropertyResult {
	custom: boolean;
	basename: string;
	name: string;
}

interface ParseOptions {
	context?: string;
	positions?: boolean;
}

interface WalkOptions {
	enter?: (node: CssNode) => void;
	leave?: (node: CssNode) => void;
}

// The slice of css-tree the facet reads.
interface CssTree {
	// The grammar's dictionary of known properties, keyed by base name, its type
	// dictionary (the math functions are the ones whose grammar builds on
	// `calc-sum`), plus the matchers the resolver asks for a VERDICT.
	lexer: {
		properties: Record<string, object>;
		types: Record<string, TypeDefinition>;
		getType: (name: string) => TypeDefinition | null;
		matchType: (type: string, value: string) => { error: MatchError | null };
		matchProperty: (property: string, value: string) => { error: MatchError | null };
	};
	// Parse a property name; throws when the grammar cannot read it.
	property: (raw: string) => PropertyResult;
	// Parse a value (or other context) into a node tree; throws on bad input.
	parse: (text: string, options?: ParseOptions) => CssNode;
	// Walk a parsed tree, visiting every node.
	walk: (ast: CssNode, options: WalkOptions) => void;
	// Regenerate the source text of a node.
	generate: (node: CssNode) => string;
}

const requireModule = createRequire(__filename);
const cssTree: CssTree = requireModule("css-tree");

// What kind of grammar problem was found. `math` is a malformed math function
// call; `property` is the value not fitting the property's grammar; `unknown`
// is a property the grammar does not know (no verdict to give).
type ProblemKind = "math" | "property" | "unknown";

// One problem: the kind, the span it occupies in the value, and the raw grammar
// message (the parser's own words, kept only as a detail — prose is the report's).
type ValueProblem = { kind: ProblemKind; span: Span; detail: string | null };

// A verdict: valid / invalid / not-checkable, and the problems behind a `false`.
type Verdict = { valid: boolean | null; problems: ValueProblem[] };

const wholeValue = (value: string): Span => ({ start: 0, end: value.length });

// Does a grammar syntax tree (transitively) build on `calc-sum`? That is the
// grammar's OWN word for "a math function", so recognising one needs no list of
// names: `calc`, `min`, `max`, `clamp`, `round`, `hypot`, `abs`, `sin` … all
// reference `calc-sum`; `blur`, `rgb`, `var` do not. A new math function in the
// grammar is recognised the moment css-tree knows it.
const referencesCalcSum = (node: TypeSyntaxNode, seen: Set<TypeSyntaxNode> = new Set()): boolean => {
	if (seen.has(node)) return false;
	seen.add(node);
	if (node.type === "Type" && node.name === "calc-sum") return true;

	return [node.term, node.syntax, ...(node.terms ?? [])].some((child) => child !== undefined && referencesCalcSum(child, seen));
};

// The math function names, read once from the grammar's type dictionary.
let mathNames: Set<string> | null = null;
const mathFunctionNames = (): Set<string> => {
	if (mathNames) return mathNames;
	const names = new Set<string>();
	for (const [typeName, definition] of Object.entries(cssTree.lexer.types ?? {})) {
		if (typeName.endsWith("()") && referencesCalcSum(definition.syntax)) names.add(typeName.slice(0, -2));
	}
	mathNames = names;

	return names;
};

const spanOfNode = (node: CssNode, value: string): Span => {
	const loc = node.loc;
	if (!loc) return wholeValue(value);

	return { start: loc.start.offset, end: loc.end.offset };
};

// Walk the parsed value: every math function call is matched against its OWN
// function-type grammar. The property matcher accepts a broken call — this is
// the gap that fills. A call mentioning `var()` has an argument only
// substitution can settle, so it is left unjudged; a broken call is not
// descended into (the spanning problem already covers everything inside it).
const mathProblems = (node: CssNode, value: string, out: ValueProblem[]): void => {
	if (node.type === "Function" && node.name && mathFunctionNames().has(node.name)) {
		const text = cssTree.generate(node);
		if (!text.includes("var(")) {
			const match = cssTree.lexer.matchType(`${node.name}()`, text);
			if (match.error) {
				out.push({ kind: "math", span: spanOfNode(node, value), detail: firstLine(match.error.message ?? "") });

				return;
			}
		}
	}
	node.children?.forEach((child) => mathProblems(child, value, out));
};

// The span a property mismatch points at: `mismatchOffset`/`mismatchLength`
// bound the offending token; a grammar that names no token spans the value.
const mismatchSpan = (error: MatchError, value: string): Span => {
	const start = Math.min(Math.max(error.mismatchOffset ?? error.offset ?? 0, 0), value.length);
	const length = Math.max(error.mismatchLength ?? 0, 0);
	const end = length > 0 ? Math.min(start + length, value.length) : value.length;

	return { start, end };
};

const parseValue = (value: string): CssNode | null => {
	try {
		return cssTree.parse(value, { context: "value", positions: true });
	} catch {
		return null;
	}
};

// Check one concrete value against CSS syntax. A custom property has no property
// verdict (`valid: true`) but its math calls are still checked. An unknown
// property is "not checkable" (`valid: null`), reported as an `unknown` problem
// so the fact is explicit — never guessed in either direction.
const checkValue = (property: string, value: string): Verdict => {
	const text = String(value);
	const problems: ValueProblem[] = [];
	const ast = parseValue(text);
	if (ast) mathProblems(ast, text, problems);
	if (problems.length) return { valid: false, problems };
	if (property.startsWith("--")) return { valid: true, problems: [] };
	try {
		const match = cssTree.lexer.matchProperty(property, text);
		if (!match.error) return { valid: true, problems: [] };
		const detail = firstLine(match.error.message ?? "");
		if (/unknown property|not applicable/i.test(detail)) return { valid: null, problems: [{ kind: "unknown", span: wholeValue(text), detail }] };

		return { valid: false, problems: [{ kind: "property", span: mismatchSpan(match.error, text), detail }] };
	} catch (error) {
		const detail = firstLine(error instanceof Error ? error.message : String(error));

		return { valid: null, problems: [{ kind: "unknown", span: wholeValue(text), detail }] };
	}
};

export { cssTree, checkValue };
export type { CssNode, CssLocation, MatchError, TypeDefinition, TypeSyntaxNode, PropertyResult, ParseOptions, WalkOptions, CssTree, Span, ProblemKind, ValueProblem, Verdict };
