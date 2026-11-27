"use strict";

// How a CSS value REFERS to a variable: `var(--x)`. The reader is the language's
// own — the substitution walk only asks every registered language for its next
// reference and takes the earliest. A reference may carry a fallback
// (`var(--x, 4px)`), which is used only when the name is undeclared.

import { closingParen, topLevelComma } from "@md-code/follow-architecture/utils/text.js";
import type { VariableToken } from "@md-code/follow-architecture/css/syntax/language.js";

const CSS_VARIABLE_RE = /\bvar\(\s*(--[\w-]+)/;

const cssToken = (text: string, match: RegExpExecArray): VariableToken => {
	const open = text.indexOf("(", match.index);
	const close = closingParen(text, open);
	if (close < 0)
		return {
			name: match[1],
			start: match.index,
			end: text.length,
			fallback: null,
			broken: { kind: "unterminated-var" },
		};
	const inner = text.slice(open + 1, close);
	const comma = topLevelComma(inner);

	return {
		name: match[1],
		start: match.index,
		end: close + 1,
		fallback: comma < 0 ? null : inner.slice(comma + 1).trim(),
		broken: null,
	};
};

// The next `var(--x)` in the text, or null.
const references = (text: string): VariableToken | null => {
	const match = CSS_VARIABLE_RE.exec(text);

	return match ? cssToken(text, match) : null;
};

export { references };
