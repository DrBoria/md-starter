"use strict";

// This package's ESLint config: the shared preset and the md-code plugins.
// The plugins are required by name: `@md-code/config` is the config package, not
// a plugin host, and the rules themselves are ordinary ESLint plugins.

const { next } = require("@md-code/config/eslint");
const { createSagaRule } = require("@md-code/eslint-plugin/rule/create-saga-rule");
const { euPlugin } = require("@md-code/entities-uniqueness");
const { cuPlugin } = require("@md-code/component-uniqueness");
const { uuPlugin } = require("@md-code/utils-uniqueness");

const entitiesRule = createSagaRule(euPlugin);
const componentsRule = createSagaRule(cuPlugin);
const utilsRule = createSagaRule(uuPlugin);

module.exports = [
	{ ignores: ["**/node_modules/**", "**/dist/**", "**/reports/**", "**/.turbo/**"] },
	...next,
	{
		plugins: {
			"md-code-entities": { rules: { "entities-uniqueness": entitiesRule } },
			"md-code-components": { rules: { "component-uniqueness": componentsRule } },
			"md-code-utils": { rules: { "utils-uniqueness": utilsRule } },
		},
		rules: {
			"md-code-entities/entities-uniqueness": "error",
			"md-code-components/component-uniqueness": "error",
			"md-code-utils/utils-uniqueness": "error",
		},
	},
];
