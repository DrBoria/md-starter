"use strict";

// FOLDING a value's pieces into the concrete text it reaches.
//
// Expressions are folded first (a reference like `var()` that an expression
// RETURNS is only visible once it is folded). Then every variable reference in
// the text is substituted from the scope, left to right, and each substitution
// may itself quote expressions and variables — the same walk, recursively, until
// nothing is left. A variable declared in several media queries multiplies the
// branches; a variable with no declaration and no fallback is a reported
// problem, never a skipped name.
//
// WHICH notation a reference uses (`var(--x)`, `$x`, `#{…}`) is the LANGUAGE's
// business: the registered languages supply their reference tokenizers, and this
// walk takes the EARLIEST match of all of them. Nothing here spells a language.

import type { Expression } from "ts-morph";
import { expressionValue } from "./expression";
import type { Scope, ScopeEntry } from "./scope";
import { referenceTokenizers, type VariableToken } from "@md-code/follow-architecture/css/syntax/language.js";
import type { Branch, BranchProblem, Piece } from "./pieces";
import { firstLine } from "@md-code/follow-architecture/utils/text.js";

// Where a value is resolved: the scope and the way back to TypeScript.
type ResolveContext = { scope: Scope; expression: (index: number) => Expression | null };

const BRANCH_LIMIT = 64;

const problemKey = (problem: BranchProblem): string => `${problem.kind}|${problem.name ?? ""}|${problem.text ?? ""}`;

const uniqueProblems = (problems: BranchProblem[]): BranchProblem[] => [
	...new Map(problems.map((problem) => [problemKey(problem), problem])).values(),
];

// The variable a text refers to next, whichever language names it: every
// registered tokenizer is asked, and the EARLIEST match is the next to
// substitute. Ties keep the first registered language's token.
const nextVariable = (text: string): VariableToken | null => {
	let best: VariableToken | null = null;
	for (const tokenize of referenceTokenizers()) {
		const token = tokenize(text);
		if (token && (!best || token.start < best.start)) best = token;
	}

	return best;
};

// A variable is looked up by NAME in ONE map: the language that declared it chose
// the spelling (`--gap`, `$gap`), and the resolver never asks which language.
const entriesOf = (token: VariableToken, scope: Scope): ScopeEntry[] | undefined => scope.variables.get(token.name);

const failed = (branch: Branch, problems: BranchProblem[]): Branch[] => [
	{ ...branch, problems: uniqueProblems([...branch.problems, ...problems]) },
];

// A variable declared in several places (media variants) becomes one branch per
// declaration; each branch keeps the media query it read.
const expandEntries = (
	input: { branch: Branch; token: VariableToken; entries: ScopeEntry[] },
	context: ResolveContext,
	stack: readonly string[],
): Branch[] => {
	const { branch, token, entries } = input;
	const before = branch.text.slice(0, token.start);
	const after = branch.text.slice(token.end);
	const out: Branch[] = [];
	for (const entry of entries) {
		const resolved = resolvePieces(entry.pieces, { scope: context.scope, expression: entry.expression }, [
			...stack,
			token.name,
		]);
		for (const inner of resolved) {
			if (inner.problems.length) {
				out.push({ ...branch, problems: uniqueProblems([...branch.problems, ...inner.problems]) });
				continue;
			}
			const text = before + inner.text + after;
			// The substituted branch is dynamic (or a directive) if EITHER side was: a
			// runtime placeholder survives the substitution, so its shape is still only
			// a SHAPE and must never be grammar-blamed as a concrete value.
			const dynamic = branch.dynamic || inner.dynamic ? true : undefined;
			const directive = branch.directive || inner.directive;
			out.push(
				...substituteText(
					{
						text,
						object: branch.object ?? inner.object,
						media: branch.media ?? entry.media ?? inner.media,
						problems: branch.problems,
						dynamic,
						directive,
					},
					context,
					stack,
				),
			);
		}
	}

	return out.slice(0, BRANCH_LIMIT);
};

const substituteText = (branch: Branch, context: ResolveContext, stack: readonly string[]): Branch[] => {
	if (branch.problems.length) return [branch];
	const token = nextVariable(branch.text);
	if (!token) return [branch];
	if (token.broken) return failed(branch, [token.broken]);
	if (stack.includes(token.name)) return failed(branch, [{ kind: "cyclic-var", name: token.name }]);
	const entries = entriesOf(token, context.scope);
	if (entries?.length) return expandEntries({ branch, token, entries }, context, stack);
	if (token.fallback === null) return failed(branch, [{ kind: "undeclared-var", name: token.name }]);

	return substituteText(
		{ ...branch, text: branch.text.slice(0, token.start) + token.fallback + branch.text.slice(token.end) },
		context,
		stack,
	);
};

// Fold two branch lists, keeping the object label they carry, the object
// literals a fixed path was absent in, and whether the value is runtime-dynamic.
const crossValues = (
	branches: Branch[],
	values: { text: string; origin: string | null; dynamic?: boolean }[],
	absent: { object: string; text: string }[] = [],
): Branch[] => {
	const out: Branch[] = [];
	for (const branch of branches) {
		for (const value of values) {
			if (out.length >= BRANCH_LIMIT)
				return out.map((item) => ({
					...item,
					problems: uniqueProblems([...item.problems, { kind: "too-many-variants" }]),
				}));
			const merged = [...(branch.absent ?? []), ...absent];
			const dynamic = branch.dynamic || value.dynamic ? true : undefined;
			out.push({
				text: branch.text + value.text,
				object: branch.object ?? value.origin,
				media: branch.media,
				problems: branch.problems,
				directive: branch.directive,
				dynamic,
				...(merged.length ? { absent: merged } : {}),
			});
		}
	}

	return out;
};

// Fold a declaration's pieces: expressions first, then the references in the
// text they produced. The order matters — a reference can be the VALUE an
// expression returns, so it is only visible after the expression is folded.
const resolvePieces = (pieces: Piece[], context: ResolveContext, stack: readonly string[] = []): Branch[] => {
	let branches: Branch[] = [{ text: "", object: null, media: null, problems: [] }];
	for (const piece of pieces) {
		if (piece.kind === "text") {
			branches = branches.map((branch) => ({ ...branch, text: branch.text + piece.text }));
			continue;
		}
		const node = context.expression(piece.index);
		const value = node
			? expressionValue(node, context.scope)
			: { values: [], problems: [{ kind: "missing-node", text: firstLine(piece.text) }], directive: false };
		if (value.directive) {
			// A nested block, not a value: it contributes no text to THIS value.
			branches = branches.map((branch) => ({ ...branch, directive: true }));
			continue;
		}
		// A branch that resolves nothing is a REPORTED problem, but it does not
		// erase the branches that DID resolve: a nested ternary may reach two arms
		// and leave a runtime call unresolved, so both are kept side by side.
		const failedBranches = value.problems.length
			? branches.map((branch) => ({ ...branch, problems: uniqueProblems([...branch.problems, ...value.problems]) }))
			: [];
		if (!value.values.length) {
			branches = failedBranches;
			continue;
		}
		const absent: { object: string; text: string }[] = (value.absent ?? []).map((object) => ({
			object,
			text: piece.text,
		}));
		branches = [...crossValues(branches, value.values, absent), ...failedBranches];
	}

	return branches.flatMap((branch) => substituteText(branch, context, stack));
};

export { resolvePieces };
export type { ResolveContext };
