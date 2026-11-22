/**
 * Types-only entry (`@md-code/code-diff/interface`).
 *
 * Republishes the board's public TYPE surface and nothing at runtime. The
 * package manifest declares this subpath; this module makes the declaration
 * real by emitting `dist/interface/types.d.ts` (plus an empty JS stub that
 * keeps the subpath resolvable as a module).
 */
export type * from "../index.js";
