/**
 * Types-only entry (`@md-code/sections/code-diff/interface`).
 *
 * Mirrors the original package's `./interface` subpath: it republishes the
 * board's public TYPE surface and nothing at runtime. The source package's
 * manifest declared this subpath but shipped no module for it; the sections
 * copy makes the declaration real without adding runtime code.
 */
export type * from '@md-code/sections/default/data-display/CodeDiff/model/index.js';
