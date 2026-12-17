"use strict";

// This package's ESLint config: the shared preset and the md-code plugins.
// The plugins are required by name: `@md-code/config` is the config package, not
// a plugin host, and the rules themselves are ordinary ESLint plugins.

const { next } = require("@md-code/config/eslint");
const entities = require("@md-code/entities-uniqueness").plugin;
const components = require("@md-code/component-uniqueness").plugin;
const utils = require("@md-code/utils-uniqueness").plugin;

// The canon folders are the only options this package sets; every path the
// rules write is derived from the directory the lint runs in.
module.exports = [
	{ ignores: ["**/node_modules/**", "**/dist/**", "**/reports/**", "**/.turbo/**"] },
	...next,
	{
		plugins: {
			"md-code-entities": entities,
			"md-code-components": components,
			"md-code-utils": utils,
		},
		rules: {
			"md-code-entities/entities-uniqueness": "error",
			"md-code-components/component-uniqueness": [
				"error",
				{
					componentsFolder: ["packages/components/atoms", "packages/components/molecules", "packages/sections"],
				},
			],
			"md-code-utils/utils-uniqueness": ["error", { utilsFolder: ["packages/utils"] }],
		},
	},
];
