"use strict";

// drop-same-symbol — two entities that resolve to the SAME declaration are two
// references to one type, not two duplicates.
//
// The identity is captured at normalization (`resolvedDeclaration: {file, pos}`,
// see normalizer/index.ts) through the type checker, so renamed imports,
// re-exports and `import("./x").Foo` qualified names all collapse to the one
// declaration they name. The `aliasOf` text comparison in the decision-maker
// only sees the spelling a file happened to use.

const sameSymbol = (a, b) => {
	const left = a && a.resolvedDeclaration;
	const right = b && b.resolvedDeclaration;
	if (!left || !right) return false;
	return left.file === right.file && left.pos === right.pos;
};

const test = (match) => {
	if (!sameSymbol(match.a, match.b)) return null;
	const decl = match.a.resolvedDeclaration;
	return `same declaration: ${match.a.name} and ${match.b.name} both resolve to the declaration at ${decl.file}:${decl.pos} (usage, not a duplicate)`;
};

export const name = "drop-same-symbol";
export { test, sameSymbol };
