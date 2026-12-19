"use strict";

// packages/eslint-plugin/index.ts — the standard ESLint v9 plugin entry point
// (§1.4 of the architecture document, the commented block after create-saga-rule):
// a domain-blind factory { meta, rules, configs } that knows no product.
// The plugin does not know which rules are passed to it: the rule list and their metas
// arrive as a parameter of the caller (a product or a shared config).

import type { Rule } from "eslint";

/** Plugin meta: name and version — they belong to the caller, not the plugin. */
export interface PluginMeta {
	readonly name: string;
	readonly version: string;
}

/** The configuration the plugin emits outward: recommended with all its rules. */
export interface PluginConfigs {
	readonly recommended: {
		readonly plugins: Record<string, { readonly meta: PluginMeta; readonly rules: Record<string, Rule.RuleModule> }>;
		readonly rules: Record<string, string>;
	};
}

/**
 * The standard ESLint v9 plugin entry point.
 *
 * Returns the `{ meta, rules, configs }` object — exactly what
 * Flat Config ESLint v9 requires (§1.4). Rules are neither created nor listed here:
 * the plugin is domain-blind, it only packs the passed rules into a recommended
 * config.
 */
export const createEslintPlugin = (meta: PluginMeta, rules: Record<string, Rule.RuleModule>): {
	readonly meta: PluginMeta;
	readonly rules: Record<string, Rule.RuleModule>;
	readonly configs: PluginConfigs;
} => ({
	meta,
	rules,
	configs: {
		recommended: {
			plugins: { [meta.name]: { meta, rules } },
			rules: Object.fromEntries(Object.keys(rules).map((name) => [name, meta.name === "" ? "" : `${meta.name}/${name}`])),
		},
	},
});
