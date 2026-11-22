"use strict";

// THE SCOPE a declaration may read, as plain data. Variables and object
// literals — the resolver only needs the shape, so the shape lives alone and
// `scope.ts` builds it from documents and templates.
//
// ONE variable map: a name is just a NAME. Which syntax declares it (`--gap`,
// `$gap`, `@gap` for a language added later) is the syntax provider's decision
// when it produces facts; the resolver looks the name up here and never asks
// which syntax spelled it. A NEW syntax means a new provider, not a new field.

import type { Expression, ObjectLiteralExpression } from "ts-morph";
import { uniqueBy } from "remeda";
import type { Piece } from "./pieces";

// One object literal the project declares and the name it was declared under.
// Its members may be the value a path read reaches. The resolver does not know
// which file declares it — a caller hands it the literals a role declared.
type ObjectLiteral = { name: string; node: ObjectLiteralExpression };

// One declaration of a variable in scope. Its value is PIECES, because a
// variable may itself quote an expression (`--x: ${theme.x}px`); `media` keeps
// the media query it was declared under, and `expression` is how its pieces get
// back to TypeScript.
type ScopeEntry = { name: string; pieces: Piece[]; media: string | null; declaredLine: number | null; expression: (index: number) => Expression | null };

// Every variable a declaration may read, by NAME, and the object literals a read
// may reach. Empty objects when the caller names no object role — never filled
// from a project-wide literals scan.
type Scope = {
	variables: Map<string, ScopeEntry[]>;
	objects: ObjectLiteral[];
};

const emptyScope = (): Scope => ({ variables: new Map(), objects: [] });

// Two entries are the same only when name, media query AND value agree; two
// object literals only when the same literal was collected twice.
const entryKey = (entry: ScopeEntry): string => `${entry.name}|${entry.media ?? ""}|${entry.pieces.map((piece) => (piece.kind === "text" ? piece.text : `\u0000${piece.text}`)).join("")}`;

const objectKey = (object: ObjectLiteral): string => `${object.name}|${object.node.getSourceFile().getFilePath()}|${object.node.getStart()}`;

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
		for (const [name, entries] of scope.variables) merged.variables.set(name, [...(merged.variables.get(name) ?? []), ...entries]);
		merged.objects.push(...scope.objects);
	}

	return normalizeScope(merged);
};

// The same scope with a different object set: resolution is asked of the object
// literals ONE invariant named, not of any project-wide list.
const withObjects = (scope: Scope, objects: readonly ObjectLiteral[]): Scope => ({ ...scope, objects: [...objects] });

export { emptyScope, mergeScopes, normalizeScope, withObjects };
export type { Scope, ScopeEntry, ObjectLiteral };
