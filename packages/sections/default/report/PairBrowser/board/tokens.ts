// ── INK AND LANGUAGE ────────────────────────────────────────────────────────
//
// Prism says what a piece of source IS (`keyword`, `string`); the pair zone theme
// says what it looks like. The inks are therefore read from the zone's status map
// and never written here, and a class the map does not name falls back to plain
// text rather than to an invented colour.
//
// A report may bring its own highlighter; this is the default one.

import { tokensOf } from "@md-code/components/code-view/tokenizer";
import { languageOf } from "@md-code/utils/text";
import { pairTheme } from "@md-code/styles";

/** One coloured piece of a source line: the text and the ink it is drawn in. */
export interface PairToken {
	readonly text: string;
	readonly ink?: string;
}

/** A report's own highlighter: one line of source and the path of the file it is from. */
export type PairTokenize = (text: string, path: string | undefined) => readonly PairToken[];

const ALIAS: Readonly<Record<string, string>> = {
	"template-string": "string",
	boolean: "number",
	builtin: "function-variable",
	punctuation: "dim",
};
const statusInk: Readonly<Record<string, { readonly content: string } | undefined>> = pairTheme.colors.status;

/** The ink of one Prism class: the status pair of the pair zone, else chrome. */
export const inkOf = (type: string): string | undefined => {
	const key = ALIAS[type] ?? type;

	return statusInk[key]?.content;
};

/** The board's default highlighter: Prism tokens painted with the pair inks. */
export const defaultTokenize: PairTokenize = (text, path) => {
	const code = tokensOf(text, languageOf(path));

	return code.map((token) => {
		const ink = inkOf(token.type);

		return ink === undefined ? { text: token.text } : { text: token.text, ink };
	});
};
