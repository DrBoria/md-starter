"use strict";

// Fixture config for the CLI/e2e suites. Parser and plugin are repo-local:
// @typescript-eslint/parser is a devDependency of THIS package and the plugin
// is the built dist/index.js — no workspace (../..) or DebugMCP escapes.
const path = require("node:path");
const tsParser = require("@typescript-eslint/parser");
const components = require("../dist/index.js");

module.exports = [
	{
		files: ["tests/**/*.{ts,tsx,js,jsx}"],
		languageOptions: {
			parser: tsParser,
			parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" },
		},
		plugins: { "md-code": components },
		rules: {
			"md-code/component-uniqueness": [
				"error",
				{
					// The rule root is declared here: every relative path in a config
					// resolves against it, never against the process cwd.
					root: path.resolve(__dirname, "..", "..", ".."),
					componentsFolder: [
						"packages/component-uniqueness/tests/NOT_duplicates",
						"packages/component-uniqueness/tests/NOT_duplicates/styled",
						"packages/component-uniqueness/tests/NOT_duplicates/mui",
					],
					rawHtml: true,
					parts: true,
					thresholds: { error: 0.55, warn: 0.2 },
				},
			],
		},
	},
];
