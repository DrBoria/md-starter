// The DEFAULT highlighter for standalone/library use of CodeView.
//
// CodeView never hard-depends on a highlighter for its frame: a consumer may
// pass pre-highlighted `html` (the FA report keeps highlight.js) or its own
// `highlight` function. Only when neither is supplied does the molecule fall
// back to this module, which uses Prism (already a `@md-code/components`
// dependency). Only TypeScript / JavaScript / JSON / YAML are registered: the
// library shows architecture code, and registering fewer grammars keeps the
// bundle small.

import Prism from "prismjs";
import "prismjs/components/prism-javascript.js";
import "prismjs/components/prism-typescript.js";
import "prismjs/components/prism-json.js";
import "prismjs/components/prism-yaml.js";

/** Language aliases Prism does not guarantee, mapped to a registered id. */
const ALIASES: Readonly<Record<string, string>> = {
  ts: "typescript",
  js: "javascript",
  yml: "yaml",
};

/** Escapes text so an unknown grammar still yields safe, intact markup. */
const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Highlights `code` as `lang` with Prism, defaulting to TypeScript. Falls back
 * to escaped plain text when the grammar is not registered, so the output is
 * always a valid HTML string.
 */
export const defaultHighlight = (code: string, lang = "typescript"): string => {
  const resolved = ALIASES[lang] ?? lang;
  const grammar = Prism.languages[resolved];
  if (!grammar) return escapeHtml(code);
  return Prism.highlight(code, grammar, resolved);
};
