"use strict";

// THE OPTIONAL, CHEAPER SOURCE OF `references` (option `usage: index`, CLI
// `--usage index`): an answer computed from an index of IDENTIFIER OCCURRENCES
// instead of from a program that holds the whole repository. The default stays
// the checker (`entities/ast/usage.ts`), whose answer is what this mode
// approximates: it is faster and costs less memory, and it is wrong wherever two
// modules use one name for different things.
//
// The index is one pass over the text of every scanned file with `ts.createScanner`
// — tokens, no AST, no project, no checker. Per name it keeps, per file: how many
// standalone occurrences, how many after a dot (`?.` included — a member, not the
// value), how many import specifiers (a binding, but the checker counts it as a
// reference too), how many `export … from` specifiers (a republish, which
// `usedIn` excludes), and whether the file declares the name at top level (then
// every occurrence in it belongs to that declaration, not to the name).
//
// The answer keeps the shape and the meaning of `ReferencesFact`
// (`entities/facts.ts:138`): `total`, `outside`, `files`, `usedIn`.

import * as fs from "node:fs";
import * as path from "node:path";
import { ts } from "ts-morph";
import type { ReferencesFact } from "@md-code/follow-architecture/entities/facts.js";


// One file's part of a name: the occurrences the scanner saw, split by the role
// each one plays. `declares` marks a file that owns the name at its own top level.
type Occurrences = {
	declares: boolean;
	// Value positions: `foo`, `foo(…)`, `{ foo }`, `x = foo`.
	plain: number;
	// After `.` or `?.`: `a.foo` — a member of `a`, never the name itself.
	member: number;
	// `import { foo } from …` — the checker counts the binding as a reference.
	imported: number;
	// Inside `export { … } from` — a republish: `files` counts it, `usedIn` does not.
	exported: number;
	// The declaration identifier itself is not a use.
	declared: number;
};

const empty = (): Occurrences => ({ declares: false, plain: 0, member: 0, imported: 0, exported: 0, declared: 0 });

// name → file → what that file does with the name.
type NameIndex = Map<string, Map<string, Occurrences>>;

// The running answer while the files of one name are counted.
type Sums = { total: number; outside: number; where: string[]; used: string[] };

const emptySums = (): Sums => ({ total: 0, outside: 0, where: [], used: [] });

let index: NameIndex | null = null;

const isDeclKeyword = (kind: ts.SyntaxKind): boolean =>
	kind === ts.SyntaxKind.FunctionKeyword ||
	kind === ts.SyntaxKind.ClassKeyword ||
	kind === ts.SyntaxKind.ConstKeyword ||
	kind === ts.SyntaxKind.LetKeyword ||
	kind === ts.SyntaxKind.VarKeyword ||
	kind === ts.SyntaxKind.InterfaceKeyword ||
	kind === ts.SyntaxKind.TypeKeyword ||
	kind === ts.SyntaxKind.EnumKeyword ||
	kind === ts.SyntaxKind.AbstractKeyword ||
	kind === ts.SyntaxKind.AsyncKeyword;

// One file's text → its occurrences. The scanner is the parser's own lexer: it
// knows a comment from a string from a template from a regex, which is the reason
// the index can be built without an AST at all.
// eslint-disable-next-line complexity, max-lines-per-function -- a token scanner is a state machine: the roles (value / member / import / export / declaration) are decided from one running cursor and the previous token, and the branches are its states.
const scanInto = (into: NameIndex, rel: string, text: string): void => {
	const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.JSX, text);
	const touch = (name: string): Occurrences => {
		let files = into.get(name);
		if (!files) {
			files = new Map<string, Occurrences>();
			into.set(name, files);
		}
		let found = files.get(rel);
		if (!found) {
			found = empty();
			files.set(rel, found);
		}

		return found;
	};
	let previous: ts.SyntaxKind = ts.SyntaxKind.Unknown;
	let depth = 0;
	// `export { … } from "x"`: the names between the braces, kept until `from`
	// says they are a republish. Any other token ends the guess.
	let pendingExport: string[] | null = null;
	let pendingState: "idle" | "after-export" | "in-list" | "after-close" = "idle";
	// `import { … } from` / `import x from`: the same shape, marked as a binding.
	let pendingImport: string[] | null = null;
	let importing = false;
	// The next identifier is a declaration of its own name (`function foo`).
	let declareNext = false;
	const flush = (names: string[] | null, field: "exported" | "imported"): void => {
		for (const name of names ?? []) touch(name)[field] += 1;
	};
	for (;;) {
		const kind = scanner.scan();
		if (kind === ts.SyntaxKind.EndOfFileToken) break;
		if (kind === ts.SyntaxKind.OpenBraceToken) {
			depth += 1;
			if (pendingState === "after-export") {
				pendingExport = [];
				pendingState = "in-list";
			} else if (pendingState !== "in-list") {
				flush(pendingExport, "exported");
				pendingExport = null;
				pendingState = "idle";
				flush(pendingImport, "imported");
				pendingImport = null;
				importing = false;
			}
			previous = kind;
			continue;
		}
		if (kind === ts.SyntaxKind.CloseBraceToken) {
			depth -= 1;
			if (pendingState === "in-list") pendingState = "after-close";
			previous = kind;
			continue;
		}
		if (kind === ts.SyntaxKind.ExportKeyword) {
			flush(pendingExport, "exported");
			pendingExport = null;
			pendingState = "after-export";
			declareNext = false;
			previous = kind;
			continue;
		}
		if (kind === ts.SyntaxKind.ImportKeyword) {
			importing = true;
			pendingImport = null;
			previous = kind;
			continue;
		}
		if (kind === ts.SyntaxKind.FromKeyword) {
			flush(pendingExport, "exported");
			pendingExport = null;
			pendingState = "idle";
			flush(pendingImport, "imported");
			pendingImport = null;
			importing = false;
			previous = kind;
			continue;
		}
		if (kind === ts.SyntaxKind.Identifier) {
			const name = scanner.getTokenText();
			const found = touch(name);
			if (declareNext && depth === 0) {
				found.declares = true;
				found.declared += 1;
				declareNext = false;
			} else if (pendingState === "in-list") {
				if (pendingExport !== null) pendingExport.push(name);
			} else if (pendingState === "after-export") {
				// `export const x` / `export default x`: no list, the name is a value.
				pendingState = "idle";
				if (previous === ts.SyntaxKind.DotToken || previous === ts.SyntaxKind.QuestionDotToken) found.member += 1;
				else found.plain += 1;
			} else if (importing) {
				pendingImport?.push(name);
				found.imported += 1;
				if (pendingImport === null) pendingImport = [name];
			} else if (previous === ts.SyntaxKind.DotToken || previous === ts.SyntaxKind.QuestionDotToken) {
				found.member += 1;
			} else {
				found.plain += 1;
			}
			previous = kind;
			continue;
		}
		// Anything else ends a list being guessed at (an `as` alias keeps it: the
		// LOCAL name is a binding of the imported one, and the checker names the
		// pair by the one on the left).
		if (kind !== ts.SyntaxKind.CommaToken && kind !== ts.SyntaxKind.AsKeyword) {
			if (pendingState !== "idle") {
				flush(pendingExport, "exported");
				pendingExport = null;
				pendingState = "idle";
			}
			if (pendingImport !== null || importing) {
				flush(pendingImport, "imported");
				pendingImport = null;
				importing = false;
			}
		}
		if (depth === 0 && isDeclKeyword(kind)) declareNext = true;
		else if (kind !== ts.SyntaxKind.DefaultKeyword) declareNext = false;
		previous = kind;
	}
	flush(pendingExport, "exported");
	flush(pendingImport, "imported");
};

// Build the index for the files this run can see. Called once, before any file is
// read: an answer about a name is a statement about every file, so a partial
// index would answer with a part of the truth.
const primeUsageIndex = (repoRoot: string, repoFiles: readonly string[]): void => {
	const into: NameIndex = new Map();
	for (const rel of repoFiles) {
		let text: string;
		try {
			text = fs.readFileSync(path.join(repoRoot, rel), "utf8");
		} catch {
			continue;
		}
		scanInto(into, rel, text);
	}
	index = into;
};

// A member of an object or a shape is named after the property; a value, a
// function, a class or a type is named after the binding. The two are counted from
// different occurrences, which is what keeps `a.foo` from reading as a use of `foo`.
const isMemberKind = (kindName: string | null | undefined): boolean =>
	kindName === "PropertyDeclaration" ||
	kindName === "MethodDeclaration" ||
	kindName === "PropertySignature" ||
	kindName === "MethodSignature" ||
	kindName === "EnumMember" ||
	kindName === "GetAccessor" ||
	kindName === "SetAccessor";

// How many uses of the name one file's part counts, given the role the
// declaration plays (a member is counted from its occurrences after a dot).
const tally = (member: boolean, found: Occurrences): number =>
	member ? found.member : found.plain + found.imported + found.exported;

// The name's parts in every file but the declaring one: `outside` counts the
// occurrences, `where` the files that mention it, `used` the files that would
// break without it. A file that owns the name is skipped — its occurrences are
// its own declaration, not a use.
const sumParts = (files: Map<string, Occurrences>, rel: string, member: boolean): Sums => {
	const sums = emptySums();
	for (const [file, found] of files) {
		if (file !== rel && found.declares) continue;
		const n = tally(member, found);
		sums.total += n;
		if (file === rel) continue;
		sums.outside += n;
		if (n > 0) sums.where.push(file);
		if (isUse(member, found)) sums.used.push(file);
	}

	return sums;
};

// Whether a file's occurrences are USES rather than a republish or a member of
// another object: `usedIn` counts places that would break if the name went away.
const isUse = (member: boolean, found: Occurrences): boolean =>
	member ? found.member > found.exported : found.plain + found.imported > 0;

// The answer for one name, in the shape `usageFact` returns. `null` where the
// question does not apply — the same rule as the checker path: only a named,
// exported piece has a reach beyond itself.
const usageFromIndex = (
	name: string | null,
	rel: string,
	exported: boolean,
	kindName: string | null | undefined,
): ReferencesFact | null => {
	if (index === null || name === null || !exported) return null;
	const files = index.get(name);
	if (files === undefined) return { total: 0, outside: 0, files: [], usedIn: [] };
	const sums = sumParts(files, rel, isMemberKind(kindName));

	return { total: sums.total, outside: sums.outside, files: sums.where.sort(), usedIn: sums.used.sort() };
};

export { primeUsageIndex, usageFromIndex };
