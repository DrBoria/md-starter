"use strict";

// A STYLE LANGUAGE is what makes a new stylesheet language a folder, not a
// rewrite. Every language implements ONE contract:
//
//   id              the name rules and the report use (`css`, …)
//   exts            which files it claims
//   parse           text → postcss root (the only syntax-specific part)
//   facts           the document facts, optionally enriched (a language that has
//                   variables/mixins returns a wider type)
//   referenceTokens how a value REFERS to a variable (`var(--x)`, `$x`, …) — a
//                   list of tokenizers, so the substitution walk never spells a
//                   language's notation itself
//
// The registry is DATA, not a switch: adding `less` or `stylus` is a `register()`
// call, and every rule written against `css.declarations` keeps working because
// the SHAPE does not change — only who parsed the text.
//
// The `DocumentFacts` set is a MULTI-PRODUCER contract (every language assembles
// it), so it stays an explicit interface — the base shape every language shares.

import type { Root } from "postcss";
import * as configError from "@md-code/follow-architecture/report/configErrors.js";
import * as cssLanguage from "./css";
import * as sassLanguage from "./scss";
import { references as cssReferences } from "./css/reference";
import { references as sassReferences } from "./scss/reference";
import type { DocumentFacts, DocumentOptions } from "./styled/document";
import type { BranchProblem, Span } from "@md-code/follow-architecture/css/value/pieces.js";

// One variable reference found in a value: the range it covers, the name it
// names, the fallback it offers and the diagnostic the tokenizer found. Its
// `kind` is not stored — the tokenizer that built it already knows the notation.
type VariableToken = Span & { name: string; fallback: string | null; broken: BranchProblem | null };

// A language's reference reader: the NEXT variable reference in the text, or null.
type ReferenceTokenizer = (text: string) => VariableToken | null;

interface StyleLanguage {
	id: string;
	exts: string[];
	parse: (text: string) => Root;
	facts: (text: string, options?: DocumentOptions) => DocumentFacts;
	referenceTokens?: ReferenceTokenizer[];
}

const languages = new Map<string, StyleLanguage>();

const register = (language: StyleLanguage): StyleLanguage => {
	if (!language?.id || typeof language.facts !== "function") throw configError.styleLanguageIncomplete();
	languages.set(language.id, { exts: [], ...language });

	return language;
};

const list = (): StyleLanguage[] => [...languages.values()];

const byId = (id: string): StyleLanguage | null => languages.get(id) ?? null;

// Which language claims a file: by extension. No language, no facts — a syntax
// nobody registered is not silently read as CSS.
const forExt = (ext: string | null | undefined): StyleLanguage | null => {
	const wanted = String(ext ?? "").toLowerCase();

	return list().find((language) => language.exts.includes(wanted)) ?? null;
};

const forFile = (rel: string | null | undefined): StyleLanguage | null => {
	const ext =
		String(rel ?? "")
			.toLowerCase()
			.match(/\.[a-z0-9]+$/)?.[0] ?? "";

	return forExt(ext);
};

// Every registered language's reference tokenizers, flattened — what the
// substitution walk asks for, so it takes the earliest match of all notations.
const referenceTokenizers = (): ReferenceTokenizer[] => list().flatMap((language) => language.referenceTokens ?? []);

// Test hook and extension point: the built-ins are registered on load, and a
// consumer may register its own or replace one.
const reset = (): void => {
	languages.clear();
	register({ ...cssLanguage, referenceTokens: [cssReferences] });
	register({ ...sassLanguage, referenceTokens: [sassReferences] });
};

register({ ...cssLanguage, referenceTokens: [cssReferences] });
register({ ...sassLanguage, referenceTokens: [sassReferences] });

export { register, list, byId, forExt, forFile, referenceTokenizers, reset };
export type { StyleLanguage, ReferenceTokenizer, VariableToken };
