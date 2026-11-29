/**
 * `@md-code/styles/themes/types` keeps its historical specifier: the theme contract
 * has ONE home, the package root (`types.ts`), and this index re-publishes it for
 * consumers that resolve the specifier through tsconfig `paths` instead of the
 * package `exports` map (`packages/native`, `apps/*`).
 */
export type * from "@md-code/styles/types";
