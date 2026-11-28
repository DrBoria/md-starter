// Token-level Prism output for callers that paint their own code surface
// (diff boards, pair browsers): `defaultHighlight` in `./highlight.ts` returns
// HTML, which cannot be re-coloured per theme, while this module returns the
// pieces and lets the caller choose the ink.
//
// The grammars registered here are a superset of `highlight.ts`: the same four
// plus JSX/TSX, because a diff shows component files too.

import Prism from "prismjs";
import "prismjs/components/prism-javascript.js";
import "prismjs/components/prism-typescript.js";
import "prismjs/components/prism-jsx.js";
import "prismjs/components/prism-tsx.js";
import "prismjs/components/prism-json.js";

/** One piece of a highlighted line: its text and Prism's token class. */
export interface CodeToken {
	readonly text: string;
	readonly type: string;
}

/** Language aliases Prism does not guarantee, mapped to a registered id. */
const ALIASES: Readonly<Record<string, string>> = {
	ts: "typescript",
	tsx: "tsx",
	js: "javascript",
	jsx: "jsx",
	json: "json",
};

const FALLBACK_GRAMMAR = "typescript";

/** Language ids this module can tokenise; anything else falls back to TypeScript. */
const grammarOf = (lang: string): string => {
	const resolved = ALIASES[lang] ?? lang;
	return Prism.languages[resolved] ? resolved : FALLBACK_GRAMMAR;
};

/**
 * Splits `text` into typed pieces with Prism's grammar for `lang`, falling back
 * to the registered TypeScript grammar so unknown files still get tokens rather
 * than an error. The returned `type` is Prism's class name (`keyword`, `string`,
 * `class-name`, …); how a class is painted is the caller's decision, not this
 * molecule's (README §3.4: a component never picks its own colour).
 */
export const tokensOf = (text: string, lang: string): readonly CodeToken[] => {
	// Flattens Prism's nested token stream into `{ text, type }`, letting a child
	// inherit its parent's class when it has none of its own, so the caller can
	// map one class to one ink without walking a tree.
	const flatten = (stream: Prism.TokenStream, inherited: string, out: CodeToken[]): void => {
		if (typeof stream === "string") {
			out.push({ text: stream, type: inherited });
			return;
		}
		if (Array.isArray(stream)) {
			for (const piece of stream) flatten(piece, inherited, out);
			return;
		}
		const type = typeof stream.type === "string" ? stream.type : inherited;
		flatten(stream.content as Prism.TokenStream, type, out);
	};

	const grammar = grammarOf(lang);
	const out: CodeToken[] = [];
	flatten(Prism.tokenize(text, Prism.languages[grammar]), "", out);
	return out.filter((token) => token.text.length > 0);
};

/** Curried form: `tokenize("code")` for a file already known to be written in `lang`. */
export const tokenizerFor = (lang: string) => (text: string): readonly CodeToken[] => tokensOf(text, lang);
