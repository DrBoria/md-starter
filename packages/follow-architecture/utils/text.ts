"use strict";

// Small text scans shared by more than one domain. Each one is a single reading
// of a string that the resolver, the grammar checker and the report all need;
// keeping them here means one implementation of "the first line", "where a
// parenthesised group ends", "the first top-level comma".

// The first line of a multi-line message — what a report quotes when it names a
// parser error without the caret drawing under it.
const firstLine = (text: string): string => text.split("\n")[0].trim();

// The index of the `)` that closes the `(` at `open`, or -1. Nested groups are
// counted, so `calc((a - b) / 2)` closes where it looks like it does.
const closingParen = (text: string, open: number): number => {
	let depth = 0;
	for (let index = open; index < text.length; index += 1) {
		if (text[index] === "(") depth += 1;
		else if (text[index] === ")") {
			depth -= 1;
			if (depth === 0) return index;
		}
	}

	return -1;
};

// The first comma not inside a nested group — the separator of `var(--x, 8px)`.
const topLevelComma = (text: string): number => {
	let depth = 0;
	for (let index = 0; index < text.length; index += 1) {
		const char = text[index];
		if (char === "(") depth += 1;
		else if (char === ")") depth -= 1;
		else if (char === "," && depth === 0) return index;
	}

	return -1;
};

export { firstLine, closingParen, topLevelComma };
