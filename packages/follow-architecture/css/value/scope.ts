"use strict";

// THE SCOPE a declaration may read: its shape and its builder, one module.
//
// The resolver can only walk a value down to text if it knows where the names
// come from and which object literals a path may reach. Both live here:
//
//   • Variables — a name is just a NAME. Which syntax declares it (`--gap`,
//     `$gap`, `@gap` for a language added later) is the LANGUAGE's decision when
//     it produces facts; `scopeFromFacts` reads the `variableName` that language
//     marked and never inspects the spelling. ONE map, no per-syntax field.
//   • Objects — the object literals a path read may reach. NOT scanned here:
//     which literals a read uses is a ENTITY question, answered by the caller
//     (`code-entities/project`) and handed in with the resolve context.
//
// A scope is plain data, so a caller can merge a shared stylesheet's scope into a
// component's. What is missing is reported by the resolver as an undeclared
// variable — never skipped.

import type { Expression, ObjectLiteralExpression, Project, SourceFile } from "ts-morph";
import { uniqueBy } from "remeda";
import { SK } from "@md-code/follow-architecture/entities/ast/tree.js";
import { pushGroup } from "@md-code/follow-architecture/utils/group.js";
import {
	expressionNodesOf,
	templateLiteralSource,
	type TemplateLiteralNode,
} from "@md-code/follow-architecture/css/syntax/styled/template.js";
import { piecesOfRange, type Piece } from "./pieces";
import type { DocumentFacts } from "@md-code/follow-architecture/css/syntax/styled/document.js";

// One object literal the project declares and the name it was declared under.
// Its members may be the value a path read reaches. The resolver does not know
// which file declares it — a caller hands it the literals an entity declared.
type ObjectLiteral = { name: string; node: ObjectLiteralExpression };

// One declaration of a variable in scope. Its value is PIECES, because a
// variable may itself quote an expression (`--x: ${object.x}px`); `media` keeps
// the media query it was declared under, and `expression` is how its pieces get
// back to TypeScript.
type ScopeEntry = {
	name: string;
	pieces: Piece[];
	media: string | null;
	declaredLine: number | null;
	expression: (index: number) => Expression | null;
};

// Every variable a declaration may read, by NAME, and the object literals a read
// may reach. Empty objects when the caller names no object entity — never filled
// from a project-wide literals scan.
type Scope = {
	variables: Map<string, ScopeEntry[]>;
	objects: ObjectLiteral[];
};

const emptyScope = (): Scope => ({ variables: new Map(), objects: [] });

// Two entries are the same only when name, media query AND value agree; two
// object literals only when the same literal was collected twice.
const entryKey = (entry: ScopeEntry): string =>
	`${entry.name}|${entry.media ?? ""}|${entry.pieces.map((piece) => (piece.kind === "text" ? piece.text : `\u0000${piece.text}`)).join("")}`;

const objectKey = (object: ObjectLiteral): string =>
	`${object.name}|${object.node.getSourceFile().getFilePath()}|${object.node.getStart()}`;

// Drop the duplicates a scope may have collected twice (the same template read
// by two walks, the same document merged twice).
const normalizeScope = (scope: Scope): Scope => {
	for (const [name, entries] of scope.variables) scope.variables.set(name, uniqueBy(entries, entryKey));
	scope.objects = uniqueBy(scope.objects, objectKey);

	return scope;
};

// One scope out of several: a component's own templates plus a shared
// stylesheet a caller merges in. Duplicates collapse, the rest unions.
const mergeScopes = (...scopes: Scope[]): Scope => {
	const merged = emptyScope();
	for (const scope of scopes) {
		for (const [name, entries] of scope.variables)
			merged.variables.set(name, [...(merged.variables.get(name) ?? []), ...entries]);
		merged.objects.push(...scope.objects);
	}

	return normalizeScope(merged);
};

// The same scope with a different object set: resolution is asked of the object
// literals ONE rule named, not of any project-wide list.
const withObjects = (scope: Scope, objects: readonly ObjectLiteral[]): Scope => ({ ...scope, objects: [...objects] });

// A custom property declaration as written inside template text. The name is
// CSS's own (`--x`), so no selector or property list is involved.
const CUSTOM_PROPERTY_RE = /(--[\w-]+)\s*:/g;

// The value of a declaration starts just after its `:` — but an expression is
// written as BLANKS, so whitespace skipping must stop at a blank's start or it
// would eat the expression itself.
const valueStartAt = (text: string, after: number, exprs: readonly { offset: number }[]): number => {
	const starts = new Set(exprs.map((expr) => expr.offset));
	let index = after;
	while (index < text.length && /\s/.test(text[index]) && !starts.has(index)) index += 1;

	return index;
};

// Parentheses pair up inside a value (`calc((100% - 8px) / 2)`), so a `;` only
// ends a value at depth zero. A `}` at depth zero ends the BLOCK the declaration
// sits in.
const depthAfter = (char: string, depth: number): number => {
	if (char === "(") return depth + 1;
	if (char === ")") return Math.max(0, depth - 1);

	return depth;
};

const endsValue = (char: string, depth: number): boolean => depth === 0 && (char === ";" || char === "}");

const closesQuote = (char: string, previous: string, quote: string): boolean => char === quote && previous !== "\\";

const valueEndAt = (text: string, start: number): number => {
	let depth = 0;
	let quote: string | null = null;
	for (let index = start; index < text.length; index += 1) {
		const char = text[index];
		if (quote) {
			if (closesQuote(char, text[index - 1], quote)) quote = null;
			continue;
		}
		if (char === '"' || char === "'") {
			quote = char;
			continue;
		}
		depth = depthAfter(char, depth);
		if (endsValue(char, depth)) return index;
	}

	return text.length;
};

const closingBrace = (text: string, open: number): number => {
	let depth = 0;
	for (let index = open; index < text.length; index += 1) {
		if (text[index] === "{") depth += 1;
		else if (text[index] === "}") {
			depth -= 1;
			if (depth === 0) return index;
		}
	}

	return -1;
};

// The nearest `@media` block around an offset. Several media blocks may sit side
// by side; the one whose braces contain the offset is the variant.
const MEDIA_BLOCK_RE = /@media\b([^{]*)\{/g;

const mediaAt = (text: string, position: number): string | null => {
	let found: string | null = null;
	for (const match of text.matchAll(MEDIA_BLOCK_RE)) {
		const open = text.indexOf("{", match.index);
		const close = closingBrace(text, open);
		if (position > open && (close < 0 || position < close)) found = `@media ${match[1].trim()}`;
	}

	return found;
};

const lineAt = (template: TemplateLiteralNode, text: string, offset: number): number => {
	const before = text.slice(0, offset);
	const newlines = (before.match(/\n/g) ?? []).length;

	return template.getStartLineNumber() + newlines;
};

// Every custom property declaration in one template literal (tagged or nested),
// with its value as pieces and its media variant.
const collectFromLiteral = (template: TemplateLiteralNode, add: (entry: ScopeEntry) => void): void => {
	const { text, exprs } = templateLiteralSource(template);
	if (!text.includes("--")) return;
	const nodes = expressionNodesOf(template);
	for (const match of text.matchAll(CUSTOM_PROPERTY_RE)) {
		const name = match[1];
		const from = valueStartAt(text, match.index + match[0].length, exprs);
		const to = valueEndAt(text, from);
		add({
			name,
			pieces: piecesOfRange(text, exprs, { from, to, base: 0 }),
			media: mediaAt(text, match.index),
			declaredLine: lineAt(template, text, match.index),
			expression: (index) => nodes[index] ?? null,
		});
	}
};

// The scope a whole source file offers: its templates' custom properties.
// Cached on the file — a component's styled blocks all read the same names.
// Nothing project-wide is scanned: the object literals are the caller's, not
// this file's.
const SOURCE_SCOPE = new WeakMap<SourceFile, Scope>();

const buildSourceScope = (sourceFile: SourceFile): Scope => {
	const scope = emptyScope();
	const add = (entry: ScopeEntry): void => {
		pushGroup(scope.variables, entry.name, entry);
	};
	for (const node of sourceFile.getDescendantsOfKind(SK.TemplateExpression)) collectFromLiteral(node, add);
	for (const node of sourceFile.getDescendantsOfKind(SK.NoSubstitutionTemplateLiteral)) collectFromLiteral(node, add);

	return normalizeScope(scope);
};

// A per-key cache write that also hands the value back, so a reader is one
// expression: the known scope, or the built one remembered for next time.
const remember = <Key extends object, Value>(cache: WeakMap<Key, Value>, key: Key, build: () => Value): Value => {
	const value = build();
	cache.set(key, value);

	return value;
};

const scopeFromSourceFile = (sourceFile: SourceFile): Scope =>
	SOURCE_SCOPE.get(sourceFile) ?? remember(SOURCE_SCOPE, sourceFile, () => buildSourceScope(sourceFile));

// THE REPO-WIDE SCOPE: every source file's custom properties merged into one.
// A component's styles do not declare the variables they read — a shared global
// style does, in another file — so a value can only be walked to the bottom when
// the whole project is in scope. The merge is the shared `mergeScopes`; cached
// per project and rebuilt when the project grows (the same policy the project
// scope cache uses).
const PROJECT_SCOPE = new WeakMap<Project, { count: number; scope: Scope }>();

const scopeFromProject = (sourceFile: SourceFile): Scope => {
	const project = sourceFile.getProject();
	const files = project.getSourceFiles();
	const cached = PROJECT_SCOPE.get(project);
	if (cached && cached.count === files.length) return cached.scope;

	const scope = normalizeScope(mergeScopes(...files.map(scopeFromSourceFile)));
	PROJECT_SCOPE.set(project, { count: files.length, scope });

	return scope;
};

// The scope one parsed document offers. The LANGUAGE has already marked which
// declarations are variables and under what name (`variableName`); the same walk
// covers every syntax because the knowledge of "what a variable looks like here"
// lives with the language, not here.
const scopeFromFacts = (facts: DocumentFacts): Scope => {
	const scope = emptyScope();
	for (const declaration of facts.declarations) {
		if (!declaration.variableName) continue;
		const entry: ScopeEntry = {
			name: declaration.variableName,
			pieces: declaration.pieces,
			media: declaration.media,
			declaredLine: declaration.line,
			expression: () => null,
		};
		pushGroup(scope.variables, entry.name, entry);
	}

	return normalizeScope(scope);
};

// Drop one file's scope. The project scope is cached separately and does not
// depend on this entry staying; a released file's names come back on demand.
const releaseSourceScope = (sourceFile: SourceFile): void => {
	SOURCE_SCOPE.delete(sourceFile);
};

export {
	emptyScope,
	mergeScopes,
	normalizeScope,
	withObjects,
	scopeFromSourceFile,
	scopeFromProject,
	scopeFromFacts,
	releaseSourceScope,
};
export type { Scope, ScopeEntry, ObjectLiteral };
