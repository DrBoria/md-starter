// The package's ORDINARY rule set. `base.js` is the repo's standard rules
// (eslint:recommended + both typescript-eslint recommended sets, security,
// `any`/`as unknown`/suppression bans); it is required by path, not by the
// `@md-code/config` package name, so resolution never depends on how pnpm hoists
// workspace links.
//
// The three uniqueness products ARE wired here (below): that is what makes them
// work in an editor, where no whole-workspace pass runs. They stay cheap per
// package because each rule builds its catalogue ONCE per process (from the
// shared file index when it is warm) and writes it to a package-private path —
// the repo-wide `reports/*-catalog.json` artifacts still come from the one
// full-repo products pass. The architecture rule is NOT wired here: it builds a
// repo-wide ts-morph state per process, i.e. one full scan per package.
const baseConfig = require("@md-code/config/eslint/base");
const productsConfig = require("@md-code/config/eslint/products");
// The parser comes from `../eslint/products.js` (the last fragment): this
// package has no `@typescript-eslint/parser` of its own to resolve.

// `tests/**` is ignored ENTIRELY, matching the follow-architecture engine's own
// `eslint.config.mjs` (FA precedent). The `tests/duplicates/` and
// `tests/NOT_duplicates/` folders are FIXTURES — deliberately messy /
// deliberately-identical sample code the scanners READ as input — the two
// `tests/eslint.config*.js` files are fixture configs read the same way, and the
// `*.test.ts` files load the CJS `dist/` through `createRequire`, like FA's. The
// tests RUN via vitest; they are not package source, so they are not linted.
module.exports = [
	{
		// `package-metadata.d.ts` is the type stub that keeps `package.json` out of the tsconfig program.
		ignores: ["dist/**", "node_modules/**", "reports/**", "tests/**", "package-metadata.d.ts"],
	},
	...baseConfig,
	{
		// Type information comes from BOTH projects: `tsconfig.json` is the build
		// project and `tsconfig.eslint.json` adds what the build excludes (the
		// `report/user-report/src` UI and `vitest.config.ts`), so no linted file is
		// "not included by any tsconfig".
		files: ["**/*.ts", "**/*.tsx"],
		languageOptions: {
			parserOptions: {
				project: ["./tsconfig.json", "./tsconfig.eslint.json"],
				tsconfigRootDir: __dirname,
			},
		},
	},
	...productsConfig,
];
