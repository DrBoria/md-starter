// The theme contract's home is `themes/types.ts`; this file only republishes
// its TYPES. `export type * from` is erased at compile time and binds nothing at
// runtime, so a `types.ts` re-export of types is allowed where a value
// re-export is not (`no-re-exports`).
export type * from './themes/types.js';
