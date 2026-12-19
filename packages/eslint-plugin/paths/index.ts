"use strict";

// paths/index.ts — the single entry of the `paths` layer (§1.2: "paths/{canonical-paths,
// tsconfig-loader}.ts — canonical file keys, aliases and tsconfig loading").
// Exports: the path canonicalizer and the tsconfig loader.

export type { AliasEntry, PathCanonicalizer } from "./canonical-paths";
export { createPathCanonicalizer } from "./canonical-paths";

export { loadTsconfigs } from "./tsconfig-loader";
