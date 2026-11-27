// ── OFFSET AFTER A KEY ──────────────────────────────────────────────────────
//
// Where the value of a `key: value` pair starts in a line of source text. The key
// is matched as a word — quoted (`"k":`, `'k':`) or bare (`k:`, `k?:`) — so a
// longer name that merely ends with it does not count.

/** A letter, a digit, `_` or `$` — what makes a name a name. */
const isNameCharacter = (character: string | undefined): boolean =>
	character !== undefined && /[\w$]/.test(character);

/** The index of the opening quote that wraps `key` at `at`, or `null`. */
const quoteBefore = (line: string, at: number): string | null => {
	const before = at > 0 ? line[at - 1] : undefined;

	return before === '"' || before === "'" ? before : null;
};

/**
 * The offset just past the colon of `key` in `line`, or `null` when the line has
 * no such key.
 *
 * `offsetAfterKey("name", '  name: "x",')` → `7`, the index of the space before
 * the opening quote.
 */
const offsetAfterKey = (key: string, line: string): number | null => {
	let from = 0;

	while (from <= line.length) {
		const at = line.indexOf(key, from);
		if (at === -1) return null;
		from = at + 1;

		const quote = quoteBefore(line, at);
		if (quote === null && isNameCharacter(line[at - 1])) continue;

		let cursor = at + key.length;
		if (quote !== null && line[cursor] === quote) cursor += 1;
		if (line[cursor] === "?") cursor += 1;
		while (line[cursor] === " " || line[cursor] === "\t") cursor += 1;
		if (line[cursor] === ":") return cursor + 1;
	}

	return null;
};

export { offsetAfterKey };
