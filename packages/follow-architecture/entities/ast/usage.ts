"use strict";

// What ts-morph knows BEYOND the syntax tree: who uses a name, and who
// implements a shape. Both are questions about the whole project, so they are
// asked once per named candidate and only where the answer can change a verdict:
// a name nothing outside its file mentions is a name nobody needs.

import { notice } from "@md-code/follow-architecture/report/notices.js";
import type { Node, SourceFile } from "ts-morph";
import type { LooseNode } from "./loose";
import type { ReferencesFact } from "@md-code/follow-architecture/entities/facts.js";

const countReferences = (node: LooseNode, sf: SourceFile, relOf: (p: string) => string): ReferencesFact | null => {
	if (typeof node.findReferencesAsNodes !== "function") return null;
	let refs: Node[] = [];
	try {
		refs = node.findReferencesAsNodes();
	} catch (error) {
		const e: { message?: string } = error;
		// Who uses a name is a project-wide answer the checker may fail to give. The
		// fact is then UNKNOWN (`null`), and the reason is reported.
		notice(`the references of \`${node.getText?.() ?? "a name"}\` could not be read`, e.message ?? String(e));

		return null;
	}
	const file = sf.getFilePath();
	const outside = refs.filter((r) => r.getSourceFile().getFilePath() !== file);
	// The declaration itself is not a use.
	const uses = refs.filter((r) => r !== node);
	// WHO uses it — not only how many. "One file calls this helper" is the whole
	// question behind "does it belong to a feature or to everybody", and a count
	// cannot answer it: two files in one feature read the same as two features.
	const where = (list: Node[]): string[] => [...new Set(list.map((r) => relOf(r.getSourceFile().getFilePath())))];
	const files = where(outside);

	return {
		total: uses.length,
		outside: outside.length,
		// Every file the name APPEARS in.
		files,
		// …and the subset where it is USED: a reference inside `export { x } from
		// "./x"` republishes the name instead of using it. Two facts, no verdict —
		// whether a barrel counts as a caller is a question for the rule.
		usedIn: where(outside.filter((r) => !insideExportFrom(r))),
	};
};

// Is this reference part of an `export … from` statement? Syntax only: walk up
// to the statement that holds the name.
const insideExportFrom = (node: Node): boolean => {
	for (let current = node.getParent?.(); current; current = current.getParent?.()) {
		const kind = current.getKindName?.();
		if (kind === "SourceFile") return false;
		if (kind === "ExportDeclaration") return true;
	}

	return false;
};

// How many shapes declare themselves implementations of this one. An interface
// nobody implements is a shape the project carries and nothing depends on.
const countImplementations = (node: LooseNode): number | null => {
	if (typeof node.getImplementations !== "function") return null;
	try {
		return node.getImplementations().length;
	} catch (error) {
		const e: { message?: string } = error;
		// How many shapes implement this one is unknown when the checker fails; the
		// reason is reported rather than counted as zero.
		notice(`the implementations of \`${node.getText?.() ?? "a shape"}\` could not be read`, e.message ?? String(e));

		return null;
	}
};

// `{ references, implementations }` — every candidate answers both, `null` where
// the question does not apply (a comment has no name; a local binding's reach is
// its own file). A fact set with holes is a fact set rules cannot rely on.
const usageFact = (
	node: LooseNode,
	sf: SourceFile,
	{ exported, relOf = (p: string) => p }: { exported: boolean; relOf?: (p: string) => string },
): { references: ReferencesFact | null; implementations: number | null } => {
	const named = typeof node.getName === "function" ? node.getName() : null;
	return {
		references: named && exported ? countReferences(node, sf, relOf) : null,
		implementations:
			named && exported && node.getKindName() === "InterfaceDeclaration" ? countImplementations(node) : null,
	};
};

export { usageFact };
