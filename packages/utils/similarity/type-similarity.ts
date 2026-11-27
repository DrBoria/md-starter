// ── HOW SIMILAR TWO TYPE STRINGS ARE ────────────────────────────────────────
//
// A pure, domain-blind metric. The caller decides what a similarity MEANS (a
// percent on a ribbon, a score); this module only answers "how much do these
// two written types overlap?" with a number in [0, 1].
//
// The comparison runs on the SAME canonical spelling the matchers use
// (`normalizeTypeString`): optionality and spacing are not part of a type, so
// `Map<number, Range[]>` and `Map<number,Range[]>` are the same type (1).
// Beyond exact equality the score is the token-level Dice coefficient, so a
// generic application that shares `Map`, `Range` scores in the middle while two
// unrelated identifiers score 0.
//
// Tokens are the IDENTIFIER runs of the normalized spelling. Punctuation is
// structure, not content: a `,` or `<` is present in nearly every generic, so
// counting it would inflate a completely different type. Identifier overlap is
// what makes `Map<number,Range[]>` and `Map<string,Range[]>` partly similar and
// `HideTextMethod` / `UglyRevelation` not similar at all.

/** Punctuation that carries no meaning in its surrounding spaces, so the
 *  spaces around it are dropped: `a | b`, `Map<K, V>`, `{ a: T }`, `T[]`. */
const SPACED_PUNCTUATION = /\s*([<>,|&[\](){}:;])\s*/g;

const TYPE_TOKEN = /[A-Za-z_$][\w$]*/g;

/**
 * The canonical, comparison-ready spelling of a type string: optionality and
 * spacing removed, punctuation left untouched. A pure string normalization —
 * it knows nothing about the caller's domain and can be reused by any consumer
 * that compares two type spellings.
 */
const normalizeTypeString = (type: unknown): string =>
	String(type ?? "")
		.replace(/\s+/g, " ")
		.replace(SPACED_PUNCTUATION, "$1")
		.trim()
		.replace(/\s*\?$/, "");

/** The identifier tokens of a normalized type spelling, in order. */
const typeTokens = (type: unknown): string[] => normalizeTypeString(type).match(TYPE_TOKEN) ?? [];

/**
 * Multiset Dice over two token lists: `2·|intersection| / (|left| + |right|)`.
 * Duplicate tokens count once per shared occurrence, so `Map<string,string>`
 * vs `Map<string,number>` keeps both `Map` and the one shared `string`.
 */
const tokenDice = (left: readonly string[], right: readonly string[]): number => {
	if (left.length === 0 && right.length === 0) return 1;
	if (left.length === 0 || right.length === 0) return 0;
	const counts = new Map<string, number>();
	for (const token of left) counts.set(token, (counts.get(token) ?? 0) + 1);
	let shared = 0;
	for (const token of right) {
		const available = counts.get(token) ?? 0;
		if (available <= 0) continue;
		shared += 1;
		counts.set(token, available - 1);
	}

	return (2 * shared) / (left.length + right.length);
};

/**
 * How similar two written types are, in [0, 1]. Exact canonical equality is 1;
 * otherwise the identifier-token Dice. Symmetric.
 */
const typeSimilarity = (left: unknown, right: unknown): number => {
	const a = normalizeTypeString(left);
	const b = normalizeTypeString(right);
	if (a === b) return 1;
	if (a === "" || b === "") return 0;

	return tokenDice(typeTokens(a), typeTokens(b));
};

const WORD_TOKEN = /[A-Za-z0-9_$]+/g;

/**
 * How similar two text values are, in [0, 1] — the same graduated Dice metric,
 * applied to whitespace/case-normalized word tokens. Used by any fact whose
 * value is plain text (a CSS value, an ARIA value) where exact equality is only
 * the extreme case.
 */
const stringSimilarity = (left: unknown, right: unknown): number => {
	const normalize = (value: unknown): string =>
		String(value ?? "")
			.replace(/\s+/g, " ")
			.trim()
			.toLowerCase();
	const a = normalize(left);
	const b = normalize(right);
	if (a === b) return 1;
	if (a === "" || b === "") return 0;

	return tokenDice(a.match(WORD_TOKEN) ?? [], b.match(WORD_TOKEN) ?? []);
};

export { normalizeTypeString, typeTokens, tokenDice, typeSimilarity, stringSimilarity };
