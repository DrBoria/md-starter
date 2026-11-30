// The lint config of THIS folder's tooling, because the repository's own config
// ignores it: `scripts/**` and every `.mjs` are build/tooling files to the project
// (`eslint.config.cjs`, REPOSITORY_IGNORE), so `eslint scripts/bench` with that
// config lints nothing. This one lints the bench scripts themselves —
//
//   node ../../node_modules/eslint/bin/eslint.js --config scripts/bench/eslint.config.mjs scripts/bench
//
// — with the recommended set and nothing to disable: a measurement tool that has to
// silence a rule is measuring with a lint error in its own pocket.
//
// `globals` is not a dependency of this repository, so the Node globals these scripts
// may touch are named here instead of being pulled in by a package nobody installed.
import js from "@eslint/js";

const NODE_GLOBALS = {
	Buffer: "readonly",
	URL: "readonly",
	clearTimeout: "readonly",
	console: "readonly",
	process: "readonly",
	setTimeout: "readonly",
	structuredClone: "readonly",
};

export default [
	{
		files: ["**/*.mjs"],
		languageOptions: {
			ecmaVersion: "latest",
			sourceType: "module",
			globals: NODE_GLOBALS,
		},
		rules: { ...js.configs.recommended.rules },
	},
];
