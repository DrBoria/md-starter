// ── TITLE CASE ──────────────────────────────────────────────────────────────
//
// Every word capitalised, the rest lowered, the words joined by single spaces:
// `userProfile` → `"User Profile"`. The word breaks are `splitWords`'s, so both
// functions agree on what a word is.

import type { WordsRule } from "./splitWords.js";
import { splitWords } from "./splitWords.js";

/** Capitalise the first letter of a word, lower the rest. */
const capitalise = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** `input` written as words with a capital first letter: `user_profile` → `"User Profile"`. */
const titleCase = (input: string, rule: WordsRule = {}): string => splitWords(input, rule).map(capitalise).join(" ");

export { titleCase };
