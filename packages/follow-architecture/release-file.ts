"use strict";

// Giving a file's syntax back.
//
// Every layer memoises what it derived from a file's AST, keyed by the file or by
// its nodes, and those memos are what make a whole-repo pass affordable — the
// same file is walked by several phases, and the memos mean it is parsed and
// measured once. The price is that the whole run keeps EVERY file's syntax
// alive, which is what made a scan of a few thousand files cost gigabytes.
//
// A run does not in fact need a file after its facts are extracted: the facts are
// plain data, the node references are gone. This module is the ONE place that
// states that boundary, so the layers' memos are released together and no caller
// has to know which of them exist.

import type { SourceFile } from "ts-morph";
import { releaseFile as releaseAstFile } from "./entities/ast";
import { releaseSourceScope } from "./css/value/scope";

// Forget everything the run remembers about one file's syntax. The compiler AST
// is untouched (ts-morph recreates wrappers on demand), so a caller may still
// ask the file for text — only the memoised walk products are gone.
const releaseFile = (sf: SourceFile): void => {
	releaseAstFile(sf);
	releaseSourceScope(sf);
};

export { releaseFile };
