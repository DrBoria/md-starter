"use strict";

// WHO USES A NAME, IN ONE WALK. `findReferencesAsNodes` asks the language service
// a question about the whole program once per candidate — 38 000 questions on this
// repo, ~1.5 ms each, and every answer re-derives what the checker already knows.
// The same facts are computable in a single pass: resolve every identifier to its
// symbol, group the occurrences by that symbol, and count.
//
// The answer keeps the shape and the meaning of `ReferencesFact`
// (`entities/facts.ts`): `total` = uses (the declaration's own name is not a use,
// a use in the declaring file is), `outside` = the ones in other files, `files` =
// the distinct files, `usedIn` = those where the name is USED and not merely
// republished by `export … from`.

import * as path from "node:path";
import { ts } from "ts-morph";
import type { ReferencesFact } from "@md-code/follow-architecture/entities/facts.js";

// One file's part in a name's life: how many times the name is written there, and
// how many of those are uses rather than a republish.
type Part = { all: number; used: number; head: boolean };

// Every occurrence of one symbol in the repo, by file.
type Name = Map<string, Part>;

type Sweep = {
	// The answer for a symbol. A name the sweep never saw has no uses at all: the
	// same empty fact the language service answers with, not a hole. `null` means
	// the walk cannot be trusted for this name (see `Unsure`) and the caller must
	// ask the language service.
	references: (symbol: ts.Symbol, ownRel: string, name: string) => ReferencesFact | null;
	// Names the walk met in a shape it cannot attribute: a `declare global` block,
	// a module augmentation, a shorthand property. Counted, not hidden.
	unsure: ReadonlySet<string>;
};

const emptyPart = (): Part => ({ all: 0, used: 0, head: false });

const tallyOf = (into: Collected, symbol: ts.Symbol): Name => {
	let tally = into.names.get(symbol);
	if (tally === undefined) {
		tally = new Map();
		into.names.set(symbol, tally);
	}

	return tally;
};

const partOf = (name: Name, file: string): Part => {
	const found = name.get(file);
	if (found !== undefined) return found;
	const part = emptyPart();
	name.set(file, part);

	return part;
};

// The file a node lives in, relative to the repo — the spelling a rule sees.
const relOf = (node: ts.Node, repoRoot: string): string | null => {
	const file = node.getSourceFile().fileName;
	const rel = path.relative(repoRoot, file);

	return rel.startsWith("..") ? null : rel.split(path.sep).join("/");
};

// Is the token part of an `export … from`? The same syntax rule the language
// service answer is filtered by: walk up to the statement that holds the name.
const inExportFrom = (node: ts.Node): boolean => {
	for (let current: ts.Node | undefined = node.parent; current !== undefined; current = current.parent) {
		if (current.kind === ts.SyntaxKind.SourceFile) return false;
		if (current.kind === ts.SyntaxKind.ExportDeclaration) return true;
	}

	return false;
};

// A declaration inside `declare global { … }` or `declare module "x" { … }` does
// not own its symbol: the checker merges those declarations into a symbol of
// another file's scope, and the walk sees a different one. The language service
// resolves the merge; the walk does not, so the name is answered exactly.
const inAmbientBlock = (node: ts.Node): boolean => {
	for (let current: ts.Node | undefined = node.parent; current !== undefined; current = current.parent) {
		if (!ts.isModuleDeclaration(current)) continue;
		const flags = ts.getCombinedModifierFlags(current);
		if ((flags & ts.ModifierFlags.Ambient) !== 0) return true;
		if (current.name.kind === ts.SyntaxKind.StringLiteral) return true;
	}

	return false;
};

// The token IS the name the TARGET symbol is declared under — the definition,
// which the language service does not count as a reference. Asked of the symbol
// rather than of the parent's shape: a declaration is whatever the checker says
// declares it. An alias (`import { x }`) declares the alias, not the target, and
// the language service counts it as a reference to the target — so it is a use.
const isDefinition = (node: ts.Node, target: ts.Symbol): boolean =>
	target.declarations !== undefined && target.declarations.some((declared) => declared === node.parent);

// An alias (`import { x as y }`, `export { x as y }`) names its target: the checker
// answers references against the TARGET's symbol, and so must the sweep, or the
// same name would be counted once per alias.
const targetOf = (checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol => {
	if ((symbol.flags & ts.SymbolFlags.Alias) === 0) return symbol;
	try {
		return checker.getAliasedSymbol(symbol);
	} catch {
		return symbol;
	}
};

// Do we count this token at all? Identifiers everywhere (declarations, uses,
// member names, shorthand properties, JSX names) and the string spelling of a
// module-specifier name (`import { "x" as y }`). Nothing else in a file names a binding.
const isNameToken = (node: ts.Node): boolean => {
	if (node.kind === ts.SyntaxKind.Identifier) return true;
	if (node.kind !== ts.SyntaxKind.StringLiteral) return false;
	const parent = node.parent;

	return parent !== undefined && (ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent));
};

// `namespaced` holds the files something imports as `import * as ns`: through a
// namespace any export may be reached, and the language service answers that
// shape its own way (it even counts the namespace token itself), so a name
// declared in such a file is not answered by the walk at all.
// A name re-exported under another name (`export { PairView as Diff }`) is counted
// by the language service once per spelling of the specifier, not once per token —
// three specifiers of `PairView` in one line give it six references where the walk
// sees three tokens. Not attributable here: such a symbol is asked exactly.
const isExportAlias = (node: ts.Node): boolean => {
	const parent = node.parent;

	return parent !== undefined && ts.isExportSpecifier(parent) && parent.propertyName !== undefined;
};

// A class or interface member is answered across the type hierarchy: a use of the
// interface's `emit` is a reference to the class method that implements it, and
// the walk sees one symbol per declaration. Not attributable here — asked exactly.
const isMember = (symbol: ts.Symbol): boolean =>
	(symbol.flags & (ts.SymbolFlags.Property | ts.SymbolFlags.Method | ts.SymbolFlags.GetAccessor | ts.SymbolFlags.SetAccessor)) !== 0;

const isModuleSymbol = (symbol: ts.Symbol): boolean =>
	symbol.declarations !== undefined && symbol.declarations.some((each) => each.kind === ts.SyntaxKind.SourceFile);

const modulePath = (module: ts.Symbol, repoRoot: string): string | null => {
	for (const each of module.declarations ?? []) {
		if (each.kind !== ts.SyntaxKind.SourceFile) continue;
		const rel = relOf(each, repoRoot);
		if (rel !== null) return rel;
	}

	return null;
};

type Collected = { names: Map<ts.Symbol, Name>; unsure: Set<string>; namespaced: Set<string>; aliased: Set<ts.Symbol> };

const hasDeclarations = (symbol: ts.Symbol): boolean =>
	symbol.declarations !== undefined && symbol.declarations.length > 0;

// The symbol this token names: `{ Post }` declares a property, and the name is a
// USE of the variable that property reads — the shorthand answers for both.
const attribute = (node: ts.Node, checker: ts.TypeChecker): ts.Symbol | undefined => {
	const parent = node.parent;
	const symbol =
		parent !== undefined && ts.isShorthandPropertyAssignment(parent)
			? checker.getShorthandAssignmentValueSymbol(parent)
			: checker.getSymbolAtLocation(node);

	return symbol === undefined ? undefined : targetOf(checker, symbol);
};

// One token → one count in its symbol's tally. A declaration in an ambient block,
// or a name whose symbol has no declaration at all (an augmentation's export), is
// not attributable by this walk: the name is answered exactly instead.
const countToken = (node: ts.Node, into: Collected, checker: ts.TypeChecker, repoRoot: string): void => {
	const target = attribute(node, checker);
	if (target === undefined) return;
	const text = node.getText();
	if (isExportAlias(node)) {
		into.aliased.add(target);

		return;
	}
	if (inAmbientBlock(node) || !hasDeclarations(target)) {
		into.unsure.add(text);

		return;
	}
	const rel = relOf(node, repoRoot);
	if (rel === null) return;
	if (isModuleSymbol(target)) {
		const file = modulePath(target, repoRoot);
		if (file !== null) into.namespaced.add(file);

		return;
	}
	const part = partOf(tallyOf(into, target), rel);
	if (part.all === 0) part.head = isDefinition(node, target);
	part.all += 1;
	if (!inExportFrom(node)) part.used += 1;
};

// The whole program, one walk. Files outside the repo (the compiler's own libs, a
// dependency's `.d.ts`) are skipped: a use in them is not a use in this repo.
const collect = (program: ts.Program, repoRoot: string): Collected => {
	const checker = program.getTypeChecker();
	const into: Collected = { names: new Map(), unsure: new Set(), namespaced: new Set(), aliased: new Set() };
	for (const file of program.getSourceFiles()) {
		if (relOf(file, repoRoot) === null) continue;
		const visit = (node: ts.Node): void => {
			if (isNameToken(node)) countToken(node, into, checker, repoRoot);
			ts.forEachChild(node, visit);
		};
		ts.forEachChild(file, visit);
	}

	return into;
};

// The tally of one symbol as the fact a rule reads. The declaring file is the
// caller's business: the same name in two modules must answer for its own module.
// The declaration the caller asks about is not its own reference — the language
// service skips it, but only when nothing sortable comes before it in its file:
// a use above the declaration makes the declaration itself a counted reference.
const answerOf = (name: Name, ownRel: string): ReferencesFact => {
	let total = name.get(ownRel)?.head === true ? -1 : 0;
	const where: string[] = [];
	const used: string[] = [];
	for (const [file, part] of name) {
		total += part.all;
		if (file === ownRel) continue;
		if (part.all > 0) where.push(file);
		if (part.used > 0) used.push(file);
	}

	return { total, outside: where.reduce((sum, file) => sum + (name.get(file)?.all ?? 0), 0), files: where, usedIn: used };
};

// The symbol a NAME TOKEN declares or uses, with aliases resolved: what the
// checker would answer references about.
const nameSymbol = (checker: ts.TypeChecker, node: ts.Node): ts.Symbol | undefined => {
	const symbol = checker.getSymbolAtLocation(node);

	return symbol === undefined ? undefined : targetOf(checker, symbol);
};

const sweep = (program: ts.Program, repoRoot: string): Sweep => {
	const { names, unsure, namespaced, aliased } = collect(program, repoRoot);
	// A symbol with more than one declaration is answered per declaration by the
	// language service, and the walk keeps one tally for all of them.
	const merged = new Set<ts.Symbol>();
	for (const [symbol] of names) if ((symbol.declarations?.length ?? 0) > 1) merged.add(symbol);

	return {
		references: (symbol, ownRel, name) => {
			if (unsure.has(name) || namespaced.has(ownRel) || merged.has(symbol) || isMember(symbol) || aliased.has(symbol)) return null;
			const tally = names.get(symbol);

			// A symbol the walk never met (a declaration outside the repository, a lib
			// type) has no tally here, and "no uses" would be a claim, not an answer:
			// the caller asks exactly instead.
			return tally === undefined ? null : answerOf(tally, ownRel);
		},
		unsure,
	};
};

export { sweep, nameSymbol };
export type { Sweep };
