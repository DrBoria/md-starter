"use strict";

// The lint root is `app/`; the config states the sibling folder as part of the
// corpus. The machine folders under `ext/` are ignored, so their copies of the
// same shape are never reported.
const parser = require("@typescript-eslint/parser");
const { plugin } = require("@md-code/entities-uniqueness");

module.exports = [
	{
		files: ["**/*.ts", "../ext/**/*.ts"],
		ignores: ["**/node_modules/**", "**/dist/**"],
		languageOptions: { parser },
		plugins: { "md-code-entities": plugin },
		rules: { "md-code-entities/entities-uniqueness": ["error", { entitiesFolder: ["../ext"] }] },
	},
];
