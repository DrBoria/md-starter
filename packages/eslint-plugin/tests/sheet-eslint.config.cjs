"use strict";

// The config a reference sheet is linted with over the shared index shell.
//
// The shell (`index/worker`) owns the SQLite index, the Project and the
// normalizer call; a product owns its rule. This config wires ONE product rule
// — `@md-code/entities-uniqueness`, the canonical §1.3 example — so the sheets
// test the shell's semantics (cold and warm passes, a changed setting, a
// changed island, a removed file, an outside root) through a real rule's public
// messages, exactly as a consumer of the published plugin would.
//
// There is no canonical folder here: entities are compared against every other
// entity of the linted set, so the files of a sheet are two peers of one corpus.
//
// It exports a FUNCTION so the runner can hand a sheet its own rule options.

module.exports = (ruleOptions) => [
	{
		files: ["**/*.ts", "**/*.tsx"],
		languageOptions: { parser: require("@typescript-eslint/parser") },
		plugins: { "md-code-entities": require("@md-code/entities-uniqueness").plugin },
		rules: {
			"md-code-entities/entities-uniqueness": ["error", { ...(ruleOptions?.[0] ?? {}) }],
		},
	},
];
