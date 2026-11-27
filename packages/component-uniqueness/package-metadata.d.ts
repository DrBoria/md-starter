// Type-only view of this package's own `package.json`.
//
// `package.json` is READ at runtime through Node's package self-reference
// (`require("@md-code/component-uniqueness/package.json")` in the compiled output),
// which resolves to the real file. It is deliberately kept out of the tsc
// program: `tsc` copies every JSON module it compiles into `outDir`, and a
// `dist/package.json` carries the same `name` + `exports` as the root file, so
// the nearest-package.json lookup would make self-reference resolve to
// `dist/dist/*`. This declaration file describes the two fields the code reads
// and emits nothing.
export const name: string;
export const version: string;
