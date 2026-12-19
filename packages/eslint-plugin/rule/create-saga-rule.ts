"use strict";

// packages/eslint-plugin/rule/create-saga-rule.ts — domain-blind factory of the
// standard ESLint v9 rule on top of a Saga session (§1.4 of the architecture document,
// block "packages/eslint-plugin/rule/create-saga-rule.ts").

import type { Rule } from "eslint";

import { withSagaErrorHandler } from "../error-handler";
import { emitCliDiagnostics } from "../report/cli";
import { getOrRunSession, registerActiveProduct } from "./session";
import type { SagaRulePlugin } from "./types";

/**
 * Domain-blind factory of the standard ESLint v9 rule (§1.4).
 *
 * The signature — one `plugin` parameter, as in the document; `inputs` (cache path,
 * budgets, pool) is NO LONGER taken as a rule parameter: the base ESLint v9 config
 * knows only `files`, `ignores`, `meta.schema`, `meta.defaultOptions` and
 * `context.settings`, so domain options belong to products and arrive
 * through `context.settings`.
 *
 * The session lives for the whole run, not one file (§1.4, Step 1: "the open cache in
 * memory"): it opens on the first `Program` and closes via the process hook
 * `process.on("exit")` (ESLint gives no end-of-run event inside
 * a rule). `getOrRunSession` caches the session by `(rootDir, namespace)`,
 * so a repeat `Program` does not open the session again and does not call
 * `close()`.
 */
export const createSagaRule = <TOptions, TConfig>(plugin: SagaRulePlugin<TOptions, TConfig>): Rule.RuleModule => ({
	meta: plugin.meta,
	create(context) {
		let compiled: ReturnType<typeof plugin.compileConfig> | undefined;
		const compiledConfig = (): ReturnType<typeof plugin.compileConfig> => {
			if (compiled === undefined) compiled = plugin.compileConfig(context.options, context.settings, context.cwd);
			return compiled;
		};
		registerActiveProduct({
			rootDir: context.cwd,
			namespace: plugin.namespace,
			normalizeLayer: () => compiledConfig().normalizeLayer,
			normalizerTap: () => compiledConfig().normalizerTap,
			config: () => compiledConfig().config,
		});
		return {
			Program(programNode) {
				withSagaErrorHandler(plugin.namespace, context, () => {
					const session = getOrRunSession(context, plugin);
					const fileKey = session.canonicalizer.toCanonicalKey(context.filename);
					const items = session.diagnosticsByNamespace.get(plugin.namespace)?.get(fileKey);
					if (items && items.length > 0) {
						emitCliDiagnostics(context, programNode, items);
					}
				});
			},
		};
	},
});
