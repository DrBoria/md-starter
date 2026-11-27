// ── SPLIT WORDS ─────────────────────────────────────────────────────────────
//
// A written name broken into the words it is made of: `userProfile` →
// `["user", "Profile"]`, `billing-address` → `["billing", "address"]`. The words
// keep their own letters; capitalising them is `titleCase`'s job.

/** How to break a name into words. */
export interface WordsRule {
	/** Break `camelCase` and `PascalCase` at the capital letters. Default: `true`. */
	readonly camel?: boolean;
	/** What separates two words. Default: anything that is not a letter, a digit or `$`. */
	readonly separator?: RegExp;
}

/**
 * The words of `input`.
 *
 * With `camel` (the default) a capital letter inside a word starts a new one, so
 * `parseHTTPResponse` gives `["parse", "HTTP", "Response"]`. With
 * `camel: false` only `separator` breaks words.
 */
const splitWords = (input: string, rule: WordsRule = {}): string[] => {
	const { camel = true, separator = /[^A-Za-z0-9$]+/ } = rule;
	const spaced = camel
		? input.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
		: input;

	return spaced.split(separator).filter((word) => word !== "");
};

export { splitWords };
