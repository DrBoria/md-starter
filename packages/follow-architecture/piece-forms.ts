"use strict";

// THE FORMS A PIECE TAKES, and which piece an entity still has to describe: the
// scope a binding lives in, the value-shaped pieces the css-fact rules own, the
// module-scope `let` that `no-hidden-store` owns, and the test a described piece
// passes. `pipeline-unclassified` asks the question; the answer lives here once,
// so the phase reads as the demand it makes and nothing else. (The file was
// `pipeline-unclassified.kinds.ts` — a name that repeated its neighbour's and said
// "kinds" where it means the FORMS a candidate is judged by.)

import type { Candidate } from "./entities/facts";

// A PIECE is a candidate that can carry an entity. Every candidate the AST layer
// collects is one, except two structural cases: a variable declared INSIDE a
// function (the function answers for it) and an anonymous function handed
// straight to a call — that is the call's ARGUMENT (`.map(x => …)`), not code
// with a life of its own. A `const` is a piece only at MODULE scope.
// The kinds whose body is a scope of its own: a binding inside one is a LOCAL,
// and the function, loop or class that owns it answers for it. A `for (const x
// of …)` at the top of a module declares a loop variable, not a piece of the
// module.
const LOCAL_SCOPES = new Set([
	"FunctionDeclaration",
	"MethodDeclaration",
	"ArrowFunction",
	"FunctionExpression",
	"Constructor",
	"GetAccessor",
	"SetAccessor",
	"Block",
	"CaseClause",
	"ModuleBlock",
	"ForStatement",
	"ForOfStatement",
	"ForInStatement",
	"WhileStatement",
	"DoStatement",
	"ClassDeclaration",
	"ClassExpression",
]);
const atModuleScope = (c: Candidate): boolean => !(c.kind?.ancestors ?? []).some((a) => LOCAL_SCOPES.has(a.is ?? ""));

const isPiece = (c: Candidate): boolean => {
	if ((c.kind?.own?.is ?? null) === "VariableDeclaration") return atModuleScope(c);

	return c.name != null || c.kind?.parent?.is !== "CallExpression";
};

// A piece whose VALUE is judged by the css-fact rules, not by an entity: a
// styled/createGlobalStyle/css fragment (a tagged template), or a DATA literal
// (a token group, a breakpoint table, a rhythm origin). These are values, not
// behaviour — the settled model leaves them unclassified on purpose and checks their
// contents instead (`proper-values`, `proper-naming`, `proper-documentation`).
const VALUE_INITIALIZERS = new Set([
	"TaggedTemplateExpression",
	"ObjectLiteralExpression",
	"SatisfiesExpression",
	"AsExpression",
	"ArrayLiteralExpression",
	"NoSubstitutionTemplateLiteral",
]);
const governedByValues = (c: Candidate): boolean => VALUE_INITIALIZERS.has(c.kind?.initializer?.is ?? "");

// Is this candidate an unclassified PIECE that touches something? One piece may be
// described by two candidates — a `const` holding an arrow is the same code
// seen twice; when one of them got an entity, the piece is described. A piece
// carrying css TEMPLATES, or whose whole value is DATA, is governed by the
// css-fact rules, not by an entity.
// The two candidates of one piece do not share a line — the arrow starts on the
// line after `const X =` — so the NAME is what identifies the piece.
type Described = { lines: ReadonlySet<number>; names: ReadonlySet<string> };
const isClassified = (c: Candidate, described: Described): boolean =>
	Boolean(c.entity) || described.lines.has(c.lines?.[0] ?? 1) || (c.name != null && described.names.has(c.name));
const governedByValuesOrCss = (c: Candidate): boolean =>
	Boolean(c.framework?.css?.templates?.length) || governedByValues(c);

// A module-scope binding the language lets change is a HIDDEN STORE: `let`/`var`
// at the top of a module outlives every call and is writable from every
// importer. The `no-hidden-store` law owns that — "make it a `const`, or move the
// changing value into the function that owns it" — so asking which entity it is
// asks the wrong question. Inside a function or a block the binding is a local,
// and its owner answers for it.
const hiddenStore = (c: Candidate): boolean => c.mutable === true && atModuleScope(c);
const unclassifiedPiece = (c: Candidate, described: Described, touching: ReadonlySet<string>): boolean =>
	!isClassified(c, described) &&
	isPiece(c) &&
	Boolean(c.name) &&
	touching.has(c.name ?? "") &&
	!governedByValuesOrCss(c) &&
	!hiddenStore(c);

export { governedByValues, unclassifiedPiece };
export type { Described };
