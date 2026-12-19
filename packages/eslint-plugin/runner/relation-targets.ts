"use strict";

// packages/eslint-plugin/runner/relation-targets.ts — resolving what a relation POINTS AT.
//
// §2.6 (step 2): the level-1 codec counts a piece's relations as it reads the file and writes
// the target exactly as the source spelled it. Naming WHERE that target lives is not the
// codec's job — the codec sits in `@md-code/utils` and knows no repository, no tsconfig and no
// aliases. §1.3 gives the three shapes a target can take:
//
//   1. a file of the project → a canonical key + `dst_file_id` of `files`;
//   2. a package             → `node_modules/<package>/<submodule>`, `dst_file_id` NULL;
//   3. a global              → `global#<name>`,                 `dst_file_id` NULL.
//
// This module is the only place that decides between them. The shapes are decided WITHOUT the
// lists §1.3 bans: the question "does this specifier resolve inside the project" is asked of
// ONE function — the canonicalizer's own `resolveSpecifier`, which knows the tsconfig `paths`,
// the aliases and the extension rules. A specifier that function cannot resolve to a project
// file is a package or a global; which of the two, the specifier's own spelling says: a
// relative specifier (`./x`, `../x`) is always a file, a dotted bare name is a module symbol,
// a plain bare name is a package.

import type { Relation } from "@md-code/utils/normalize";
import type { PathCanonicalizer } from "../paths";

/** The shape of a relation's target, as §1.3 defines it. */
export type RelationTargetShape = "project-file" | "package" | "global" | "unresolved";

/** Where a written target lives. `fileKey` is non-null only for `project-file`. */
export interface RelationTarget {
	readonly shape: RelationTargetShape;
	/** The `target_symbol` of the `edges` row, in the form §1.3 spells it. */
	readonly targetSymbol: string;
	/** The file half of the target as a canonical key; `null` outside the project. */
	readonly fileKey: string | null;
}

/**
 * The symbol half of a written target, split at the `#` §1.3 uses. A target without `#` is a
 * whole module or a whole file; the symbol half is whatever follows.
 */
const symbolOf = (specifier: string): string | null => {
	const hashAt = specifier.indexOf("#");

	return hashAt === -1 ? null : specifier.slice(hashAt + 1);
};

/**
 * Split a bare specifier into `<package>` and `<submodule>` for shape 2. The first segment is
 * the package, except for a scoped one (`@org/pkg/…` — two segments); what follows is the
 * submodule. This is the grammar of a Node specifier read off the string, not a list of
 * packages, and it works for any specifier the source wrote.
 */
const packagePartsOf = (specifier: string): { readonly pkg: string; readonly submodule: string | null } => {
	const segments = specifier.split("/");
	const scoped = segments[0] !== undefined && segments[0].startsWith("@");
	const pkg = scoped ? segments.slice(0, 2).join("/") : (segments[0] ?? specifier);
	const submodule = segments.slice(scoped ? 2 : 1).join("/");

	return { pkg, submodule: submodule.length > 0 ? submodule : null };
};

/** The target of a package specifier (§1.3 shape 2, `node_modules/<pkg>/<submodule>`). */
const packageTargetOf = (specifier: string): RelationTarget => {
	const { pkg, submodule } = packagePartsOf(specifier);
	const suffix = submodule === null ? "" : `/${submodule}`;
	const symbol = symbolOf(specifier);

	return {
		shape: "package",
		targetSymbol: `node_modules/${pkg}${suffix}${symbol === null ? "" : `#${symbol}`}`,
		fileKey: null,
	};
};

/** The target of a name that is neither a file nor a package (§1.3 shape 3, `global#<name>`). */
const globalTargetOf = (specifier: string): RelationTarget => ({ shape: "global", targetSymbol: `global#${specifier}`, fileKey: null });

/** The target that names no file of the project: the row still counts, `dst_file_id` stays NULL. */
const unresolvedTargetOf = (specifier: string): RelationTarget => ({ shape: "unresolved", targetSymbol: specifier, fileKey: null });

/**
 * Resolve one written target with the canonicalizer of the repository.
 *
 * `resolveSpecifier` is the project's single resolution function, so a relative or alias
 * specifier that resolves gives here the same canonical key the rest of the run uses. The order
 * of the four branches is the order of certainty: a project file first (it resolved), then a
 * relative specifier that resolved to nothing, then a dotted name (a module symbol), then a
 * plain bare name (a package).
 */
export const resolveRelationTarget = (relation: Relation, canonicalizer: PathCanonicalizer, fromFileKey: string): RelationTarget => {
	const specifier = relation.target;
	const resolved = canonicalizer.resolveSpecifier(specifier, fromFileKey);
	if (resolved !== null) {
		// §1.3 spells a file target `<key>#<symbol>`: the file half is resolved here, the
		// symbol half stays exactly as the codec wrote it.
		const symbol = symbolOf(specifier);

		return { shape: "project-file", targetSymbol: symbol === null ? resolved : `${resolved}#${symbol}`, fileKey: resolved };
	}
	if (specifier.startsWith("./") || specifier.startsWith("../")) {
		// A relative target is a file of the project, so it cannot become a package — it is
		// unresolved: it points outside the root, or at a file that does not exist.
		return unresolvedTargetOf(specifier);
	}

	// A bare specifier with a submodule path (any `/`) is a package target
	// (`node_modules/<package>/<submodule>`, §1.3) — the `.js` in a submodule path is
	// not a module symbol. A dotted name without a path (`Math.round`) is a global
	// module symbol; any other bare name is a package.
	return specifier.includes("/") || !specifier.includes(".") ? packageTargetOf(specifier) : globalTargetOf(specifier);
};
