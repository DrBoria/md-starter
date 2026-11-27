"use strict";

// The syntax tree: what a node IS, what it is called, and where it sits.
// Everything here is a question about ONE node — never about a project, an entity
// or a folder. Names come from ts-morph itself (`getKindName`), so the engine
// speaks exactly the vocabulary of the parser.

import { SyntaxKind as SK, Node, type SourceFile } from "ts-morph";
import { notice } from "@md-code/follow-architecture/report/notices.js";
import type {
	Descriptor,
	DescendantFact,
	MemberFact,
	KindFact,
	Initializer,
} from "@md-code/follow-architecture/entities/facts.js";
import type { LooseNode } from "./loose";

// Declarations that ARE an import: the parser's own names for the three forms.
// One list, because three passes ask the same question (`file.js` twice,
// `assignments.js` once) and an import is recognised the same way in all of them.
const IMPORT_DECL_KINDS = new Set(["ImportSpecifier", "ImportClause", "NamespaceImport"]);
const isImportDecl = (decl?: LooseNode): boolean => IMPORT_DECL_KINDS.has(decl?.getKindName?.());

// Function-like nodes — the candidates for any function-shaped entity.
const FUNCTION_KINDS = new Set([
	SK.FunctionDeclaration,
	SK.FunctionExpression,
	SK.ArrowFunction,
	SK.MethodDeclaration,
	SK.GetAccessor,
	SK.SetAccessor,
]);

// Loops — body shape, not a verdict: "this body is a loop" is a rule's question.
const LOOP_KINDS = new Set([SK.ForStatement, SK.ForOfStatement, SK.ForInStatement, SK.WhileStatement, SK.DoStatement]);

// Call targets.
const CALL_KINDS = new Set([SK.CallExpression, SK.NewExpression, SK.TaggedTemplateExpression]);

// The name of a node's kind, as the parser spells it ("FunctionDeclaration").
const kindName = (node: Node): string => node.getKindName();

// A parsed file's descendants, computed ONCE per SourceFile and shared by every
// per-file walk in a run (candidate collection, comment spans, docs). A re-parsed
// file can REUSE the same SourceFile wrapper with new text (ts-morph overwrites in
// place), so the cache is guarded by the file's current text — a changed file is a
// new list. `getFullText()` returns the compiler's own text string, so the guard
// compares references, not bytes. `getDescendants()` is the dominant cost of a
// scan, so walking the file once instead of once per consumer is what makes the
// whole-repo run tractable.
const FILE_DESCENDANTS = new WeakMap<SourceFile, { text: string; list: Node[] }>();
const fileDescendants = (sf: SourceFile): Node[] => {
	const text = sf.getFullText();
	const cached = FILE_DESCENDANTS.get(sf);
	if (cached && cached.text === text) return cached.list;
	const list = sf.getDescendants();
	FILE_DESCENDANTS.set(sf, { text, list });

	return list;
};

// Give back everything this module remembers about ONE file, and hand back the
// nodes it remembered it for.
//
// The descendant list is the only STRONG reference to a file's node wrappers:
// while it lives, every wrapper stays reachable, and so does every value a
// node-keyed memo hangs off it (line, text, depth, and through them the
// candidate facts built for that file). A run that is done with a file's syntax
// — the project-wide index, once the file's facts are extracted — calls this, so
// a whole-repo pass holds one file's wrappers, not every file's. The compiler
// AST itself is untouched: re-reading the file re-creates wrappers on demand.
const releaseTree = (sf: SourceFile): Node[] => {
	const cached = FILE_DESCENDANTS.get(sf);
	FILE_DESCENDANTS.delete(sf);
	FILE_MEMOS.delete(sf);
	LINE_STARTS.delete(sf);

	return cached?.list ?? [];
};

// What this module memoises about ONE file's nodes: a start line, an end line, a
// node's type, its depth. Held PER FILE, not per node.
//
// A node-keyed WeakMap with a `delete` per node (what this used to be) leaves the
// deleted slots in the table: a whole-repo pass walks 1.3M nodes five times over,
// and the tables grow to hold every slot ever used, none of it reclaimable before
// the run ends. A plain Map inside the file's record is dropped in ONE step when
// the file is released, so nothing is left behind — and a lookup costs one map
// read of the file's record plus one read of the map, like before.
type FileMemos = {
	startLine: Map<Node, number>;
	endLine: Map<Node, number>;
	type: Map<Node, string | null>;
	depth: Map<Node, number>;
};

// The memos belong to the TEXT they were computed from, exactly like the line
// table below: a SourceFile wrapper is reused when the file is overwritten in
// place, and a memo answered for the previous text would be a stale number in a
// long-lived process (the ESLint server). The text is compared by reference with
// `getFullText()`, which returns the same string for an unchanged file.
const FILE_MEMOS = new WeakMap<SourceFile, { text: string; memos: FileMemos }>();

const memosOf = (node: Node): FileMemos => {
	const sf = node.getSourceFile();
	const text = sf.getFullText();
	const known = FILE_MEMOS.get(sf);
	if (known && known.text === text) return known.memos;
	const created: FileMemos = {
		startLine: new Map(),
		endLine: new Map(),
		type: new Map(),
		depth: new Map(),
	};
	FILE_MEMOS.set(sf, { text, memos: created });

	return created;
};

// Where each line of a file begins, built ONCE per file. The parser's own
// position lookup (`getLineAndColumnAtPos`) walks the text from the start of the
// file for every question, twice — once for the line and once for the column —
// and a whole-repo pass asks it a million times. One scan per file plus a binary
// search answers the same numbers in a few steps.
//
// A file's record is keyed by the text it was built from: the SourceFile wrapper
// is REUSED when a file is overwritten in place, so a table outliving one version
// of the text would answer for another.
const LINE_STARTS = new WeakMap<SourceFile, { text: string; starts: Int32Array }>();

const lineStartsOf = (sf: SourceFile): Int32Array => {
	const text = sf.getFullText();
	const known = LINE_STARTS.get(sf);
	if (known && known.text === text) return known.starts;

	// The five line breaks the parser counts (and `getLineNumberAtPos` counts):
	// `\n`, `\r`, `\r\n` as ONE break, U+2028 and U+2029. A table built from `\n`
	// alone would number the lines of a CRLF file differently from every other
	// reader of the same file.
	const starts: number[] = [0];
	for (let i = 0; i < text.length; i += 1) {
		const code = text.charCodeAt(i);
		if (code === 13) {
			const paired = text.charCodeAt(i + 1) === 10;
			starts.push(paired ? i + 2 : i + 1);
			if (paired) i += 1;
		} else if (code === 10 || code === 0x2028 || code === 0x2029) starts.push(i + 1);
	}
	const built = Int32Array.from(starts);
	LINE_STARTS.set(sf, { text, starts: built });

	return built;
};

// The 1-based line of a position — the same number the parser reports.
const lineAt = (sf: SourceFile, pos: number): number => {
	const starts = lineStartsOf(sf);
	let low = 0;
	let high = starts.length - 1;
	while (low < high) {
		const mid = (low + high + 1) >> 1;
		if (starts[mid] <= pos) low = mid;
		else high = mid - 1;
	}

	return low + 1;
};

// A node's text as an IDENTITY, not as formatting. A fact is compared to what
// the architecture writes by hand (`origin: { equals: "t.model" }`,
// `source: { equals: "./x" }`), so the source LAYOUT must not leak into it: a
// chain broken across lines is the same callee, and entities silently stopped
// matching the moment it was not.
//
// Two rules, one helper:
//   • a LITERAL denotes its VALUE — `'./x'` names the module `./x`, quotes are
//     syntax and the import map holds the value; `Base<'a b'>` keeps its space;
//   • everything else is its spelling with the whitespace removed — whitespace
//     can never sit inside an identifier, a dot or `[0]`.
const QUOTED_OR_SPACE = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\s+/g;
const stripLayout = (text: string): string =>
	text.replace(QUOTED_OR_SPACE, (match: string) => (/^["'`]/.test(match) ? match : ""));
const nodeText = (node: LooseNode | null): string => {
	if (!node) return "";
	const value = typeof node.getLiteralText === "function" ? node.getLiteralText() : null;
	if (typeof value === "string") return value;

	return stripLayout(String(node.getText?.() ?? ""));
};

const isFunctionNode = (n: Node): boolean => FUNCTION_KINDS.has(n.getKind());
const isLoopNode = (n: Node): boolean => LOOP_KINDS.has(n.getKind());
const isCallNode = (n: Node): boolean => CALL_KINDS.has(n.getKind());

// A class declaration or expression — a candidate like any other.
const isClassNode = (n: Node): boolean => n.getKind() === SK.ClassDeclaration || n.getKind() === SK.ClassExpression;

// Does a descendant belong to THIS piece, and not to a function nested inside
// it? A nested function is a candidate of its own, so what it does there is ITS
// work: counting it here too would attribute one line to two pieces.
const inThisPiece = (node: Node, d: Node): boolean => {
	for (let cur = d.getParent(); cur && cur !== node; cur = cur.getParent()) if (isFunctionNode(cur)) return false;

	return true;
};

// Unwrap parenthesized expressions: `() => ({...})` yields a
// ParenthesizedExpression whose `getExpression()` is the real ObjectLiteral.
const unwrapParens = (node: Node): Node => {
	let n = node;
	while (Node.isParenthesizedExpression(n)) n = n.getExpression();
	return n;
};

// ── One node: name, line, depth, members ────────────────────────────────────

// A type as the parser reads it, or "any". The CHECKER call (`getType`) is the
// single most expensive fact a scan produces, and the same member node is
// reached from more than one walk (a candidate's descendant list, its
// initializer's members), so the answer is memoised per node for the run.
const typeText = (node: Node): string | null => {
	const memos = memosOf(node);
	const cached = memos.type.get(node);
	if (cached !== undefined) return cached;
	try {
		const t = node.getType();
		const text = t.isAny() ? "any" : t.getText();
		memos.type.set(node, text);

		return text;
	} catch (error) {
		// The checker fails on an import it cannot resolve (a broken path, a package
		// that is not installed). That is NOT a type: the fact is UNKNOWN, and an
		// unknown type must not take the analysis of the whole run down with it. The
		// reason is reported, so a partial answer never passes for a clean one.
		const file = node.getSourceFile?.()?.getFilePath?.() ?? "?";
		const e: { message?: string } = error;
		notice(`a type could not be read (${file})`, e.message ?? String(e));
		memos.type.set(node, null);

		return null;
	}
};

// Raw per-member facts of an object literal: `[{name, is, type}]`. The engine
// records DATA, not verdicts — "does this literal have methods?" is a query
// (`members: { some: { is: { equals: "MethodDeclaration" } } }`).
// A property whose initializer is a LITERAL also carries the VALUE it was written
// with (`'#182022'`, `12`, `0`). That is what makes an object's `colors: { section:
// '#182022' }` readable as a COLOUR — a property of the thing itself, not of the
// folder it sits in.
const literalValueOf = (property: LooseNode): string | number | null => {
	const init = property.getInitializer?.();
	if (!init) return null;
	if (Node.isNumericLiteral(init)) return Number(init.getLiteralText());
	if (Node.isStringLiteral(init) || Node.isNoSubstitutionTemplateLiteral(init)) return init.getLiteralText();

	return null;
};

// A member whose initializer is ANOTHER object literal carries its own members —
// that is what makes `spec.colors.section` reachable as a fact. The walk stops at
// MAX_MEMBER_DEPTH so a pathological literal cannot turn a report into a full tree
// walk; what is NOT an object literal (`new Map(…)`, a call, a method shorthand)
// simply has no `members`, instead of an empty list that would read like "none".
const MAX_MEMBER_DEPTH = 4;

const memberFacts = (objLit: { getProperties(): LooseNode[] }, depth = 0): MemberFact[] =>
	objLit.getProperties().map((p) => {
		const init = p.getInitializer?.() ?? null;
		const nested = depth < MAX_MEMBER_DEPTH && init !== null && Node.isObjectLiteralExpression(init) ? init : null;

		return {
			name: typeof p.getName === "function" ? p.getName() : null,
			is: kindName(p),
			type: typeText(p),
			value: literalValueOf(p),
			...(nested ? { members: memberFacts(nested, depth + 1) } : {}),
		};
	});

// A descendant is meaningful when it is not a SyntaxList and not a punctuation
// token. Keywords (NumberKeyword, …) are kept — they are meaningful.
const isMeaningful = (d: Node): boolean => {
	if (d.getKind() === SK.SyntaxList) return false;
	const k = d.getKind();
	if (k >= SK.FirstToken && k <= SK.LastToken) return d.getKindName().endsWith("Keyword");

	return true;
};

const startLine = (n: Node): number => {
	// The SourceFile wrapper is REUSED when a file is overwritten in place, so its
	// line span is not cached (its children are new wrappers and cache safely).
	if (n.getKind() === SK.SourceFile) return lineAt(n.getSourceFile(), n.getStart());
	const memos = memosOf(n);
	const cached = memos.startLine.get(n);
	if (cached !== undefined) return cached;
	const line = lineAt(n.getSourceFile(), n.getStart());
	memos.startLine.set(n, line);

	return line;
};

// A candidate's OWN IDENTITY: where it starts — file, line and column, as one
// comparable value. A name is not an identity (three files have a `run`), a line
// is not one either (a `const` and its arrow start on the same line), so every
// fact that points at a piece can point at this instead of at a name that
// aliases.
const selfOf = (rel: string, sf: SourceFile, pos: number): string => {
	const line = lineAt(sf, pos);
	const column = pos - lineStartsOf(sf)[line - 1] + 1;

	return `${rel ?? ""}:${line}:${column}`;
};

// Depth of a node below `root` (0 = a direct child of the root).
const depthOf = (n: Node, root: Node): number => {
	let depth = 0;
	let p = n.getParent();
	while (p && p !== root) {
		depth += 1;
		p = p.getParent();
	}

	return depth;
};

// A node's absolute depth from the SourceFile (the SourceFile itself is 0),
// memoised per node. For a TRUE descendant of `root`, `depthOf` is the difference
// of two absolute depths — a subtraction instead of a fresh parent walk per
// descendant. Only used where the node is known to descend from the root.
const depthFromFile = (n: Node): number => {
	const memos = memosOf(n);
	const cached = memos.depth.get(n);
	if (cached !== undefined) return cached;
	const parent = n.getParent();
	const depth = parent ? depthFromFile(parent) + 1 : 0;
	memos.depth.set(n, depth);

	return depth;
};

// A node's own name. `getName()` throws on a destructured parameter
// (`({ a, b }) => …`): ts-morph's `getNameNode()` is undefined for a binding
// pattern, so the pattern's own text is what names it.
const nameOfNode = (node: LooseNode): string | null => {
	if (typeof node.getNameNode === "function") {
		const nameNode = node.getNameNode();

		return nameNode ? String(nameNode.getText()) : null;
	}

	return typeof node.getName === "function" ? (node.getName() ?? null) : null;
};

// Raw facts for ONE node, as the `kind` fact describes it. Every facet of
// `kind` — own, parent, ancestors, children, siblings, descendants — answers
// with this same descriptor; the extras (`depth`, `nested`, `members`, …) are
// what that particular facet knows on top of it.
const descriptor = (node: LooseNode): Descriptor => ({
	is: kindName(node),
	name: nameOfNode(node),
	line: startLine(node),
});

// Raw facts for one descendant node, relative to `root` (a file or a
// candidate). `nested` is set on function-like / loop nodes: true when another
// function-like node sits between the node and `root`.
const descendantFact = (d: LooseNode, root: Node, depth = 0): DescendantFact => {
	const f: DescendantFact = { ...descriptor(d), depth };
	if (d.getKind() === SK.AsExpression) {
		// The cast target as written; "is it `unknown`?" is the rule's question.
		f.type = d.getTypeNode()?.getText() ?? null;
	}
	if (Node.isObjectLiteralExpression(d)) f.members = memberFacts(d);
	if (isFunctionNode(d) || isLoopNode(d)) f.nested = isNestedIn(d, root) || (isFunctionNode(root) && d !== root);
	return f;
};

// Is a function-like descendant nested inside another function-like node that
// is itself inside the candidate?
const isNestedIn = (fn: Node, candidate: Node): boolean => {
	let n = fn.getParent();
	while (n && n !== candidate) {
		if (isFunctionNode(n)) return true;
		n = n.getParent();
	}

	return false;
};

// The lines a node spans, as ONE fact: `lines[0]` is where it starts,
// `lines[lines.length - 1]` where it ends, and everything the node contains is
// between them. A line count is `lines.length` — there is no second field for it.
const endLine = (n: Node): number => {
	if (n.getKind() === SK.SourceFile) return lineAt(n.getSourceFile(), n.getEnd());
	const memos = memosOf(n);
	const cached = memos.endLine.get(n);
	if (cached !== undefined) return cached;
	const line = lineAt(n.getSourceFile(), n.getEnd());
	memos.endLine.set(n, line);

	return line;
};

// The consecutive lines `first..last` inclusive, as a plain array — the one
// spelling of "a span of lines" shared by `linesOf` (a node) and `linesOfRange`
// (a comment's trivia range).
const rangeLines = (first: number, last: number): number[] => {
	const out: number[] = [];
	for (let i = first; i <= last; i += 1) out.push(i);
	return out;
};

const linesOf = (node: Node): number[] => rangeLines(startLine(node), endLine(node));

// Is the declaration published? `export` sits on the STATEMENT, never on the
// value: for `export const f = () => …` it is written on the variable statement,
// so the search walks up to the node that carries it.
const isExported = (node: Node): boolean => {
	let target: LooseNode = node;
	while (target.getParent) {
		if (
			typeof target.getModifiers === "function" &&
			target.getModifiers().some((m) => m.getKind() === SK.ExportKeyword)
		)
			return true;
		const parent = target.getParent();
		if (!parent || parent.getKind() === SK.Block || parent.getKind() === SK.SourceFile) break;
		target = parent;
	}
	return false;
};

// May the binding be reassigned? That is the `let`/`var` token and nothing else.
const isMutable = (node: Node): boolean => {
	if (!Node.isVariableDeclaration(node)) return false;
	const list = node.getParent();
	if (!Node.isVariableDeclarationList(list)) return false;
	const kind = String(list.getDeclarationKind());

	return kind === "let" || kind === "var";
};

// ── The `kind` fact: a node's place in the tree ─────────────────────────────
//
// ONE fact for the node's position, and ONE shape for every entry in it. A rule
// that says "a function" is almost always too wide — a function is a
// declaration, a field of an object literal, a callback, a class method…
//
//   kind.own         — the node itself
//   kind.parent      — what holds it
//   kind.ancestors   — everything above it, nearest first
//   kind.children    — its direct children
//   kind.siblings    — the nodes next to it
//   kind.descendants — everything below it, flat
//   kind.initializer — what a declaration is initialised with
//
// Every entry is the SAME descriptor — `{ is, name, line }` — plus whatever that
// node has on top (`depth`, `nested`, `members`, …). One interface means one set
// of filters: `is`, `origin`, `members`, `depth` are queried with `equals` /
// `in` / `any` / … like any other fact, and no entry needs its own vocabulary.
// "What is around and below this node" is ONE question with ONE answer.
// The docs the parser attached to this declaration. A function carries its own;
// a binding does not — its doc hangs on the STATEMENT that declares it, and a
// function expression is what that binding is initialised WITH, so it is the
// same statement's doc. The climb goes through those wrappers only: never to an
// enclosing function, whose doc says nothing about this node.
const isVariableHolder = (n: LooseNode): boolean => {
	const kind = n.getKind();

	return kind === SK.VariableDeclaration || kind === SK.VariableDeclarationList;
};

const jsDocsOf = (n: LooseNode): Node[] => n.getJsDocs?.() ?? [];
const parentOf = (n: LooseNode): LooseNode | undefined => n.getParent?.();

const holdsAsInitializer = (parent: LooseNode | undefined, child: LooseNode): boolean =>
	parent !== undefined && parent.getKind() === SK.VariableDeclaration && parent.getInitializer?.() === child;

const docsOf = (node: LooseNode): Node[] => {
	let holder: LooseNode = node;
	while (holder.getKind() !== SK.VariableStatement) {
		const parent = parentOf(holder);
		if (!isVariableHolder(holder) && !holdsAsInitializer(parent, holder)) break;
		holder = parent;
	}
	const docs = jsDocsOf(holder);

	return docs.length ? docs : jsDocsOf(node);
};

// Everything below the node: no SyntaxList, no punctuation tokens — and the
// node's own documentation, which the parser keeps beside it rather than inside
// it. A doc block is a node like any other, so "what is written above this
// declaration" is a query over the same list, told apart by `is`.
const descendantsOf = (node: LooseNode): DescendantFact[] => {
	const docs = docsOf(node);
	const descendants = node.getDescendants();
	// The common case has no attached docs, and `getDescendants()` already yields
	// each node once — so no seen-set (and no per-node identity string) is built.
	// Every node here is a true descendant of `node`, so its depth is the difference
	// of the (memoised) depth-from-file, not a fresh parent walk.
	if (docs.length === 0) {
		const rootDepth = depthFromFile(node);

		return descendants.filter(isMeaningful).map((d) => descendantFact(d, node, depthFromFile(d) - rootDepth - 1));
	}

	const seen = new Set<string>();
	const nodes = [...docs, ...descendants].filter((d) => {
		// Identity is kind + span, not `getPos()`: several nodes start at the same
		// position (a statement, its declaration list and its first keyword all
		// begin together), and keying by position dropped the whole statement.
		const id = `${d.getKind()}:${d.getStart()}:${d.getEnd()}`;
		if (seen.has(id)) return false;
		seen.add(id);

		return isMeaningful(d);
	});

	return nodes.map((d) => descendantFact(d, node, depthOf(d, node)));
};

const ancestorsOf = (n: LooseNode): Descriptor[] => {
	const ancestors: Descriptor[] = [];
	let cur: LooseNode | undefined = n.getParent?.();
	for (let depth = 0; cur !== undefined && depth < 8; depth += 1) {
		ancestors.push(descriptor(cur));
		cur = cur.getParent?.();
	}

	return ancestors;
};

const initializerFact = (initializer: Initializer | null): Initializer | null => {
	if (!initializer) return null;

	return {
		is: initializer.is,
		origin: initializer.origin,
		members: initializer.members ?? [],
		...(initializer.value !== undefined ? { value: initializer.value } : {}),
	};
};

const kindFact = (n: LooseNode, initializer: Initializer | null = null): KindFact => {
	const parent: LooseNode | null = n.getParent?.() ?? null;

	return {
		own: descriptor(n),
		parent: parent ? descriptor(parent) : null,
		ancestors: ancestorsOf(n),
		children: (n.getChildren?.() ?? []).map(descriptor),
		siblings: (parent?.getChildren?.() ?? []).filter((c) => c !== n).map(descriptor),
		descendants: descendantsOf(n),
		initializer: initializerFact(initializer),
	};
};

export {
	SK,
	kindName,
	fileDescendants,
	releaseTree,
	isImportDecl,
	nameOfNode,
	nodeText,
	isFunctionNode,
	isCallNode,
	isClassNode,
	inThisPiece,
	unwrapParens,
	typeText,
	memberFacts,
	isMeaningful,
	startLine,
	selfOf,
	linesOf,
	rangeLines,
	isExported,
	isMutable,
	depthOf,
	descriptor,
	descendantFact,
	descendantsOf,
	kindFact,
};
