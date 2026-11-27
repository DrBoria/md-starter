"use strict";

// Split a string into its whitespace-separated tokens, as written, without
// duplicates. A class list is the case this was born from, but the reading is
// any string of tokens: `md:hover:grid-cols-3` is ONE token with variants —
// splitting it further would turn a token into things that are not tokens. What
// a token MEANS is the caller's question, not the split's.
//
// A GLOBAL utility: tailwind, a class attribute, any facet reads a token list
// the same way.

const tokenize = (text: string | null | undefined): string[] => [
	...new Set(
		String(text ?? "")
			.trim()
			.split(/\s+/)
			.filter(Boolean),
	),
];

export { tokenize };
