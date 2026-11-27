"use strict";

// THE FACT a declaration carries: what was written, every concrete reading the
// resolver reached, and what it could not reach. This module is the surface —
// the pieces, the expression folding and the variable substitution are modules
// of their own; a consumer asks for one resolution, not for the machinery.
//
// Every problem is STRUCTURED: a reading carries the grammar's `problems`
// (kind + span), and an unreached part carries a `kind` the report layer matches
// on. No sentence is composed here.

import { collapseSpaces, rawValueOf, type Branch, type BranchProblem, type Piece, type Span } from "./pieces";
import { resolvePieces, type ResolveContext } from "./substitute";
import { checkValue, type Verdict } from "./check";

// One concrete reading of a declaration value, in one object literal and one
// media variant — a grammar VERDICT (`valid` + structured `problems`) plus the
// two labels that say which reading it is. `valid` is `null` when the grammar has
// no verdict (an unknown property, a custom property) — never a guess. `object`
// is the literal name when the literals disagree (or when the reading is blamed
// on it), null when the value is not object-specific.
type ResolvedValue = Verdict & { value: string; object: string | null; mediaVariant: string | null };

// A part of the value the resolver could not reach the bottom of — the shared
// `BranchProblem` (a KIND the report matches on + its name/text) made concrete
// for a finished declaration: the `text` it applies to is required, and it may
// name the incomplete `object` (for `absent`) and the `span` it sits at.
type UnresolvedValue = BranchProblem & { text: string; object?: string; span?: Span };

// The fact a declaration carries: what was written, every concrete reading, and
// what could not be read.
type ValueResolution = {
	property: string;
	rawValue: string;
	resolvedValues: ResolvedValue[];
	unresolved: UnresolvedValue[];
};

const readingKey = (item: ResolvedValue): string => `${item.value}|${item.object ?? ""}|${item.mediaVariant ?? ""}`;

const problemKey = (item: UnresolvedValue): string =>
	`${item.kind}|${item.text}|${item.name ?? ""}|${item.object ?? ""}`;

// Record a problem once; the same reason reached through several branches is one
// fact, not several.
const recordProblem = (item: UnresolvedValue, list: UnresolvedValue[], seen: Set<string>): void => {
	const key = problemKey(item);
	if (seen.has(key)) return;
	seen.add(key);
	list.push(item);
};

// A read that needs an object literal but the rule named no object entity: say
// that as its own kind, rather than silently resolving against nothing.
const objectlessKind = (problem: BranchProblem, noObjectEntity: boolean): string =>
	noObjectEntity && problem.kind === "unresolved-expr" ? "no-object-entity" : problem.kind;

// Where problems are recorded: the list and the set that keeps them distinct.
type ProblemSink = { unresolved: UnresolvedValue[]; seen: Set<string> };

// Every problem ONE branch carries: the resolver's own kinds, the objects a
// fixed path was absent in (an object literal is incomplete, not the component),
// and an empty branch that is neither a nested block nor a value.
const collectProblems = (
	branch: Branch,
	raw: { rawValue: string; noObjectEntity: boolean },
	sink: ProblemSink,
): void => {
	const text = collapseSpaces(branch.text);
	for (const problem of branch.problems)
		recordProblem(
			{
				kind: objectlessKind(problem, raw.noObjectEntity),
				text: problem.text ?? (text || raw.rawValue),
				name: problem.name,
			},
			sink.unresolved,
			sink.seen,
		);
	if (branch.problems.length) return;
	for (const missing of branch.absent ?? [])
		recordProblem({ kind: "absent", text: raw.rawValue, object: missing.object }, sink.unresolved, sink.seen);
	// A branch that was ONLY a nested block (`${aCssFragment}`) is not an empty
	// value: the block's own declarations are checked where it was written. A
	// dynamic branch is runtime data, not an empty value either.
	if (!text && !branch.directive && !branch.dynamic)
		recordProblem({ kind: "empty", text: raw.rawValue }, sink.unresolved, sink.seen);
};

// One branch that reached the bottom, as a reading (empty/directive branches
// have nothing to judge — they are handled by `collectProblems`). A DYNAMIC
// branch carries a placeholder SHAPE: when that shape is rejected, the real
// value is still the runtime's and the component is not blamed — the reading is
// dropped instead of reported.
const collectReading = (branch: Branch, prop: string, resolvedValues: ResolvedValue[], seen: Set<string>): void => {
	const text = collapseSpaces(branch.text);
	if (!text) return;
	const verdict = checkValue(prop, text);
	if (branch.dynamic && verdict.valid === false) return;
	const item: ResolvedValue = {
		value: text,
		object: branch.object,
		mediaVariant: branch.media,
		valid: verdict.valid,
		problems: verdict.problems,
	};
	const key = readingKey(item);
	if (seen.has(key)) return;
	seen.add(key);
	resolvedValues.push(item);
};

// Resolve ONE declaration. Every branch that reaches the bottom becomes a
// `resolvedValue` (with its object/media label and the grammar's verdict);
// every branch that does not becomes an `unresolved` entry with its kind.
const resolveDeclaration = (
	declaration: { prop: string; pieces: Piece[] },
	context: ResolveContext,
): ValueResolution => {
	const rawValue = rawValueOf(declaration.pieces);
	const resolvedValues: ResolvedValue[] = [];
	const unresolved: UnresolvedValue[] = [];
	const seenReadings = new Set<string>();
	const seenProblems = new Set<string>();
	const problemSink: ProblemSink = { unresolved, seen: seenProblems };
	const raw = { rawValue, noObjectEntity: context.scope.objects.length === 0 };
	for (const branch of resolvePieces(declaration.pieces, context)) {
		collectProblems(branch, raw, problemSink);
		if (!branch.problems.length) collectReading(branch, declaration.prop, resolvedValues, seenReadings);
	}

	return { property: declaration.prop, rawValue, resolvedValues, unresolved };
};

export { resolveDeclaration };
export { resolvePieces } from "./substitute";
export { emptyScope, mergeScopes, normalizeScope, withObjects } from "./scope";
export { piecesOfRange } from "./pieces";
export { checkValue } from "./check";
export type { Piece, Span } from "./pieces";
export type { Scope, ScopeEntry, ObjectLiteral } from "./scope";
export type { ResolveContext } from "./substitute";
export type { ValueProblem, ProblemKind } from "./check";
export type { ResolvedValue, UnresolvedValue, ValueResolution };
