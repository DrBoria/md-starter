"use strict";

// A COMMENT IS A PLACE, NOT A NOTE ABOUT A PLACE.
//
// It occupies lines in a file, it sits inside (or outside) a declaration, and a
// project may want to say things about it: this kind has to carry a reason, that
// banner has to separate sections, no comment may appear outside an action. All
// of that is already the vocabulary the engine speaks — `location`, `lines`,
// `kind` — so a comment is collected as a CANDIDATE, exactly like a function or
// a type, and the architecture gives it an entity the same way.
//
// What is a fact here: which syntactic form the comment has, its raw text, the
// lines it covers and where it sits. What is NOT: whether the comment is wanted,
// long, or in the right place — that is an entity and a rule in the YAML.

import type { SourceFile, CommentRange, Node } from "ts-morph";
import { SK, isFunctionNode, isClassNode, kindFact, rangeLines, fileDescendants } from "./tree";
import { spelled } from "./kind";
import { nameOf } from "./functions";
import type { Candidate, KindFact } from "@md-code/follow-architecture/entities/facts.js";

// The three forms the language distinguishes. The doc form is not a separate
// trivia kind to the compiler — it is a block comment whose text opens with
// `*` — but it is a separate thing to every reader and to the tooling, so it is
// named as its own kind instead of leaving the YAML to slice strings.
const kindOf = (range: CommentRange, text: string): string => {
	if (range.getKind() === SK.SingleLineCommentTrivia) return "SingleLineCommentTrivia";

	return text.startsWith("/**") ? "JSDocComment" : "MultiLineCommentTrivia";
};

// One comment's span and syntactic form.
type CommentSpan = { pos: number; end: number; kind: string };

// Every comment in the file, each once, in document order. A comment is trivia
// of the token that follows it, so the walk asks every node for the comments
// around it and keeps them by position — the file itself carries the ones above
// the first token.
const rangesOf = (sf: SourceFile, descendants: readonly Node[]): CommentSpan[] => {
	const text = sf.getFullText();
	const byPos = new Map<number, CommentRange>();
	for (const node of [sf, ...descendants]) {
		const ranges = [...(node.getLeadingCommentRanges?.() ?? []), ...(node.getTrailingCommentRanges?.() ?? [])];
		for (const range of ranges) if (!byPos.has(range.getPos())) byPos.set(range.getPos(), range);
	}

	return [...byPos.values()]
		.sort((a, b) => a.getPos() - b.getPos())
		.map((range) => ({
			pos: range.getPos(),
			end: range.getEnd(),
			kind: kindOf(range, text.slice(range.getPos(), range.getEnd())),
		}));
};

// A comment is TRIVIA — text between tokens — but the parser still builds a node
// for a doc block, and that node has a subtree of its own: `JSDocParameterTag`
// (with the parameter's name), `JSDocReturnTag`, `JSDocTypeExpression`… So the
// inside of a doc block is described by the SAME machinery as any other node —
// no `tags` field, no list of known tag names, nothing to keep in sync with the
// language. Any comment that has no node of its own simply has no subtree.
const nodesByPos = (descendants: readonly Node[]): Map<number, Node> => {
	const byPos = new Map<number, Node>();
	for (const node of descendants) if (!byPos.has(node.getStart())) byPos.set(node.getStart(), node);

	return byPos;
};

// The lines a comment covers. `end` is exclusive, so the last line is the one
// the last character sits on — a block that ends with `*/` belongs to its own
// last line, not to the one after it.
const linesOfRange = (sf: SourceFile, pos: number, end: number): number[] => {
	const first = sf.getLineAndColumnAtPos(pos).line;
	const last = sf.getLineAndColumnAtPos(Math.max(pos, end - 1)).line;

	return rangeLines(first, last);
};

// The deepest function or class a comment sits inside. A doc block above a
// declaration is NOT inside it (it starts before the declaration does), which is
// the distinction a rule needs to say "no comments outside the action". The
// candidates are the file's function/class nodes, gathered once.
const pieceAt = (pos: number, pieces: readonly Node[]): Node | null => {
	let best: Node | null = null;
	for (const node of pieces) {
		if (node.getStart() > pos || node.getEnd() < pos) continue;
		if (!best || node.getStart() > best.getStart()) best = node;
	}

	return best;
};

// The comment's `kind`: its own syntactic form, and — when the parser has a
// node for it — the node's whole neighbourhood and subtree, read through `is`
// like any other code.
const commentKind = (node: Node | undefined, kind: string): KindFact =>
	node ? { ...kindFact(node), ...spelled(kind), own: { is: kind } } : spelled(kind);

// The candidates. Each one carries the same facts every other candidate carries
// (where it is, the lines it spans, what kind it is) plus what only a comment
// has: its text, markers included — the markers are what tells a doc block from
// a plain block, and stripping them would throw that away.
const commentCandidate = (
	sf: SourceFile,
	rel: string | null,
	view: { nodes: ReadonlyMap<number, Node>; pieces: readonly Node[] },
	span: CommentSpan,
): Candidate => {
	const piece = pieceAt(span.pos, view.pieces);

	return {
		name: null,
		location: { path: rel ?? null, piece: piece ? (nameOf(piece) ?? null) : null, nested: Boolean(piece) },
		lines: linesOfRange(sf, span.pos, span.end),
		kind: commentKind(view.nodes.get(span.pos), span.kind),
		text: sf.getFullText().slice(span.pos, span.end),
		// A comment has no actions: it runs nothing, writes nothing, yields
		// nothing. Stated, because every candidate answers every question.
		returns: [],
		calls: [],
		branches: [],
		assignments: [],
		parameters: [],
		exported: false,
		mutable: false,
		references: null,
		implementations: null,
	};
};

// A file's comments are the same every time it is walked in a run, and candidate
// collection walks the same file in several places (the linted file's pipeline and
// the project-wide index). So the comments are built once per SourceFile and handed
// out as shallow copies — the facets attach fields to the candidate they were
// handed. Guarded by the file's current text: overwriting a SourceFile in place
// yields a new comment set.
const COMMENTS = new WeakMap<SourceFile, { text: string; list: Candidate[] }>();
const commentsOf = (sf: SourceFile, rel: string | null): Candidate[] => {
	const text = sf.getFullText();
	const cached = COMMENTS.get(sf);
	if (cached && cached.text === text) return cached.list.map((c) => ({ ...c }));
	const descendants = fileDescendants(sf);
	const view = {
		nodes: nodesByPos(descendants),
		pieces: descendants.filter((n) => isFunctionNode(n) || isClassNode(n)),
	};
	const list = rangesOf(sf, descendants).map((span) => commentCandidate(sf, rel, view, span));
	COMMENTS.set(sf, { text, list });

	return list.map((c) => ({ ...c }));
};

// Drop this file's cached comment candidates. A run that is done with a file's
// syntax releases them with the rest of the file (see `entities/ast/tree.ts`):
// the list is plain data, but it is derived from the file and must not outlive
// the walk that needed it.
const releaseComments = (sf: SourceFile): void => {
	COMMENTS.delete(sf);
};

export { commentsOf, releaseComments };
