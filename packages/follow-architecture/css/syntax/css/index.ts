"use strict";

// Plain CSS. The reference language: it is only a parser plus the shared
// document reading, so everything it reports is available to every other syntax.

import * as postcss from "postcss";
import type { Root } from "postcss";
import {
	documentFacts,
	type DocumentFacts,
	type DocumentOptions,
} from "@md-code/follow-architecture/css/syntax/styled/document.js";

const id = "css";
const exts = [".css"];
const parse = (text: string): Root => postcss.parse(text, { from: undefined });
// A CSS custom property (`--x`) is this syntax's variable declaration; a plain
// `color` is not. The name kept is exactly what a `var(--x)` reference names.
const variableName = (prop: string): string | null => (prop.startsWith("--") ? prop : null);
const facts = (text: string, options: DocumentOptions = {}): DocumentFacts =>
	documentFacts(text, { ...options, parse, syntax: id, variableNameOf: variableName });

export { id, exts, parse, facts };
