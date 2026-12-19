/**
 * The relation vocabulary of the whole language as storage codes, for table 9 (`edges`).
 *
 * §4.3, the vocabulary shared by the whole language, of the unified architecture document:
 * there are EIGHT relations and they are the standard operations of a language, not a
 * product feature — «products cannot not use them». Each of the four products
 * reads the same edges: CU's `same-import` reads `call`, EU's `inheritance` reads
 * `declare`, UU's `shared-usages` reads `import`, `kind.chain` reads `call`, L0b reads
 * the reverse `import`.
 *
 * The codes are the position of each word in that document's list, in that document's
 * order, and they never move: document order IS code order here, so an edge row and a
 * reader of the document describe the same relation without a conversion table.
 *
 * The word stays the API: the codec writes `kind: "typeImport"` and this module maps it;
 * a consumer that reads an edge decodes back through `relationKindOf()` and needs no
 * number to talk about a relation. A name the vocabulary does not hold is rejected, not
 * mapped to 0 — a code of 0 would be an edge whose kind no product can read (§1.3: an
 * unresolved record is invisible to every filter).
 */

/**
 * The eight relations, spelled the way §4.3 spells them.
 *
 * §1.3: nothing here lists extensions, ignores or globs — this is the language's own
 * operator vocabulary, the same exception the query grammar `LEAF_OPS` lives under. One
 * declaration, and no product re-declares it.
 */
export const RELATION_KINDS = ["import", "typeImport", "export", "declare", "call", "read", "mutate", "assign"] as const;

/**
 * The subkinds §4.3 narrows a relation into. `declare` narrows into `extends`
 * (inherits) and `implements` (implements); `call` narrows into `class` for
 * `new X()`, `framework` for `<X />` and `styles` for a styled component. A plain
 * `declare` or `call` carries no subkind — the plain form — which is code 0, the
 * absence of a narrowing, and the same value the `subkind` column defaults to.
 */
export const RELATION_SUBKINDS = {
	declare: ["extends", "implements"],
	call: ["class", "framework", "styles"],
} as const;

/** The relation a subkind narrows, as a pair, so a `extends` of one relation is not confused with another's. */
type SubkindEntry = { readonly relation: string; readonly subkind: string; readonly code: number };

/**
 * Subkind codes start past the last relation code, and each `(relation, subkind)`
 * pair takes the next code in document order: one unique code per pair across the whole
 * subkind vocabulary, so never two pairs share a value (§4.3's table of narrowing).
 */
const FIRST_SUBKIND_CODE = RELATION_KINDS.length + 1;

/** One code per `(relation, subkind)` pair in document order, so no two pairs share a value. */
const subkindEntries: readonly SubkindEntry[] = Object.entries(RELATION_SUBKINDS)
	.flatMap(([relation, subkinds]) => (subkinds as readonly string[]).map((subkind) => ({ relation, subkind })))
	.map((entry, globalIndex) => ({ ...entry, code: globalIndex + FIRST_SUBKIND_CODE }));

/** One name → code map keyed by "<relation>/<subkind>", so a subkind is never read out of its relation. */
const relationSubkindCodeOf: ReadonlyMap<string, number> = new Map<string, number>(
	subkindEntries.map((entry) => [`${entry.relation}/${entry.subkind}`, entry.code] as const),
);

/** The inverse map, for a reader of a stored row. */
const relationSubkindNameOf: ReadonlyMap<number, string> = new Map<number, string>(
	subkindEntries.map((entry) => [entry.code, entry.subkind] as const),
);

const relationNameOf: ReadonlyMap<number, string> = new Map<number, string>(RELATION_KINDS.map((kind, index) => [index + 1, kind] as const));

/** The inverse of `RELATION_KINDS`, so a raw row can be decoded back into the document's word. */
const RELATION_CODE_BY_NAME: ReadonlyMap<string, number> = new Map<string, number>(
	RELATION_KINDS.map((kind, index) => [kind, index + 1] as const),
);

/**
 * The code of a relation name, as stored in `edges.edge_kind`.
 *
 * Throws on a name outside §4.3: the vocabulary is closed, so a codec that invents a
 * ninth relation is a bug, and a stored 0 would read as "no relation" to every product.
 */
export function relationCodeOfName(kind: string): number {
	return RELATION_CODE_BY_NAME.get(kind) ?? failKind(kind);
}

function failKind(kind: string): never {
	throw new Error(`Unknown relation kind "${kind}" — §4.3 defines exactly ${RELATION_KINDS.length} relations`);
}

/**
 * The code of a subkind, as stored in `edges.subkind`.
 *
 * `null` and `undefined` are code 0: §4.3 declares the plain form of `declare` and
 * `call` as the plain form, and the column's default is 0 for the same reason.
 * A subkind name the relation does not use is rejected rather than stored under 0, so
 * `read`+`extends` cannot be silently turned into `read` with no narrowing.
 */
export function subkindCodeOf(relation: string, subkind: string | null): number {
	if (subkind === null) return 0;
	const code = relationSubkindCodeOf.get(`${relation}/${subkind}`);
	if (code !== undefined) return code;
	const allowed = (RELATION_SUBKINDS as Record<string, readonly string[]>)[relation];
	const detail =
		allowed === undefined
			? `§4.3 gives no subkinds to "${relation}"`
			: `§4.3 gives "${relation}" ${allowed.join(", ")} only`;
	throw new Error(`Unknown subkind "${relation}/${subkind}" — ${detail}`);
}

/** The name of a relation code, so a reader of a raw row can say the relation in words. */
export function relationKindOf(code: number): string {
	// Codes start at 1: 0 means «no relation», never a name.
	return relationNameOf.get(code) ?? `#${code}`;
}

/** The name of a subkind code; 0 is the plain form the §4.3 matrix leaves without one. */
export function relationSubkindOf(code: number): string | null {
	if (code === 0) return null;
	return relationSubkindNameOf.get(code) ?? null;
}
