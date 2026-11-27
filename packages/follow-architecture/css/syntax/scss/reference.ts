"use strict";

// How an SCSS value REFERS to a variable: `$x` and an interpolation `#{$x}`. The
// reader is this language's own — the substitution walk only asks every
// registered language for its next reference and takes the earliest.

import type { VariableToken } from "@md-code/follow-architecture/css/syntax/language.js";

const SCSS_VARIABLE_RE = /#\{\s*\$([\w-]+)\s*\}|\$([\w-]+)/;

const scssToken = (match: RegExpExecArray): VariableToken => ({
	name: `$${match[1] ?? match[2]}`,
	start: match.index,
	end: match.index + match[0].length,
	fallback: null,
	broken: null,
});

// The next `$x` / `#{$x}` reference in the text, or null.
const references = (text: string): VariableToken | null => {
	const match = SCSS_VARIABLE_RE.exec(text);

	return match ? scssToken(match) : null;
};

export { references };
