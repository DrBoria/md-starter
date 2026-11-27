"use strict";

// A declaration value as PIECES — the literal text the template wrote and the
// expressions it quoted — plus the forms the fold builds on top of them. The
// split is a POSITION, not a marker: an expression is replaced by blanks of its
// own length in the text, so its offset still points at the place it occupies,
// and a resolver can walk back to the TypeScript node it came from.
//
// This module is the vocabulary every value reader shares: a piece, a branch
// while the pieces are folded together, the concrete reading of a path, and the
// RESULT of folding one expression (its readings and the problems beside them).

import type { TemplateExpr } from "@md-code/follow-architecture/css/syntax/styled/template.js";
import type { Span } from "@md-code/follow-architecture/utils/span.js";

// A declaration value, split at the expressions it quoted. An expression is a
// QUESTION for TypeScript, kept as an index into the template's expression list.
type Piece = { kind: "text"; text: string } | { kind: "expr"; index: number; text: string };

// A problem a reading hit on ONE branch: a KIND (a stable identifier the report
// layer matches on) plus the data the kind carries (a variable name, the text it
// applied to). Never prose — the sentence is composed in the report layer.
type BranchProblem = { kind: string; name?: string; text?: string };

// One partial reading while the pieces are folded together. `problems` is not a
// verdict about the CSS — it is "this branch could not be finished". `directive`
// marks a piece that is not a VALUE at all: a nested style block / keyframes that
// expands to declarations of its own (checked in the template that wrote it), so
// an empty directive branch is "nothing to judge", not an unresolved value.
// `absent` carries the object literals a fixed path was missing in. `dynamic`
// marks a branch whose value is only known at runtime: its text is a placeholder
// SHAPE.
type Branch = {
	text: string;
	object: string | null;
	media: string | null;
	problems: BranchProblem[];
	directive?: boolean;
	dynamic?: boolean;
	absent?: { object: string; text: string }[];
};

// One concrete reading of a path, and where it came from. `origin` is set only
// when the object literals DISAGREE — one value is not object-specific.
// `dynamic` marks a PLACEHOLDER reading (a runtime prop): its text is a shape.
type ObjectReading = { text: string; origin: string | null; dynamic?: boolean };

// What reading a path answered: the concrete readings it reached and the object
// literals whose value does NOT carry the path — a fixed path missing in SOME
// literal is an incomplete literal, not a broken read.
type ObjectRead = { readings: ObjectReading[]; absent: string[] };

// The result of folding ONE expression: the values it reaches and the problems
// it hit on the branches that reach nothing. Both are reported — a nested ternary
// may resolve two arms and leave one runtime call unresolved. `directive` marks
// an expression that is a nested STYLE BLOCK; `absent` names the object literals
// whose value does not carry the path; `dynamic` marks a value only the runtime
// knows.
type ValueResult = {
	values: ObjectReading[];
	problems: BranchProblem[];
	directive?: boolean;
	absent?: string[];
	dynamic?: boolean;
};

// A loop/map variable bound to one concrete element while an expression is
// folded — the `col` in `.map((col) => `${col}`)`.
type Bindings = ReadonlyMap<string, string>;
const NO_BINDINGS: Bindings = new Map();

// The placeholder a dynamic value contributes while a template is folded: `1`
// completes `1fr`, `1%`, `url(1)` — the SHAPE around it is what gets checked.
const DYNAMIC_PLACEHOLDER = "1";

const oneValue = (value: string): ValueResult => ({ values: [{ text: value, origin: null }], problems: [] });
const noValue = (problem: BranchProblem): ValueResult => ({ values: [], problems: [problem] });
const blockResult = (): ValueResult => ({ values: [], problems: [], directive: true });
const dynamicValue = (): ValueResult => ({
	values: [{ text: DYNAMIC_PLACEHOLDER, origin: null, dynamic: true }],
	problems: [],
	dynamic: true,
});
const absentResult = (read: ObjectRead): ValueResult => ({
	values: read.readings,
	problems: [],
	absent: read.absent.length ? read.absent : undefined,
});

// Every reading and every problem of the given results, in order: the branches of
// a conditional or a logical chain are the union of what each arm reaches.
const combine = (...results: ValueResult[]): ValueResult => {
	const absent = [...new Set(results.flatMap((result) => result.absent ?? []))];

	return {
		values: results.flatMap((result) => result.values),
		problems: results.flatMap((result) => result.problems),
		absent: absent.length ? absent : undefined,
		directive: results.some((result) => result.directive) ? true : undefined,
		dynamic: results.some((result) => result.dynamic) ? true : undefined,
	};
};

// The pieces of a range in `text`, using the ABSOLUTE offsets the expressions
// were recorded at. Both readings (a whole template, or one value string) use
// this one walk; `base` is the offset `text` starts at.
const literalPiece = (text: string, from: number, to: number, base: number): Piece[] =>
	from < to ? [{ kind: "text", text: text.slice(from - base, to - base) }] : [];

const piecesOfRange = (
	text: string,
	exprs: readonly TemplateExpr[],
	span: { from: number; to: number; base: number },
): Piece[] => {
	const next = [...exprs]
		.filter((expr) => expr.offset >= span.from && expr.offset < span.to)
		.sort((a, b) => a.offset - b.offset)[0];
	if (!next) return literalPiece(text, span.from, span.to, span.base);

	return [
		...literalPiece(text, span.from, next.offset, span.base),
		{ kind: "expr", index: next.index, text: next.text },
		...piecesOfRange(text, exprs, { from: next.offset + next.text.length, to: span.to, base: span.base }),
	];
};

// What the declaration wrote, with each expression spelled back as `${…}` so a
// report can quote it. This is a FACT, not a template: the blanks are gone.
const rawValueOf = (pieces: Piece[]): string =>
	pieces.map((piece) => (piece.kind === "text" ? piece.text : `\${${piece.text}}`)).join("");

// Whitespace in a substituted value is layout, not content: blanks and the
// spacing around them collapse to one space.
const collapseSpaces = (text: string): string => text.replace(/\s+/g, " ").trim();

export {
	NO_BINDINGS,
	DYNAMIC_PLACEHOLDER,
	oneValue,
	noValue,
	blockResult,
	dynamicValue,
	absentResult,
	combine,
	piecesOfRange,
	rawValueOf,
	collapseSpaces,
};
export type { Piece, Branch, BranchProblem, ObjectReading, ObjectRead, ValueResult, Bindings, Span };
