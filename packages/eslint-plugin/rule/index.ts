"use strict";

// THE ONE CONTROLLER OF THE PROJECT — a list of calls, one direction of data.
//
// For a lint run it asks ESLint which files it lints for this rule (through
// Node, in this process, with ESLint's own pieces — no child process and no
// second linter), adds the files the rule names besides them (a canonical
// folder outside the lint root), resolves them through `fs` (aliases
// included), asks `index/worker` for the project's graph — the stored one when
// it covers the files, a fresh pass when it does not — hands every file the
// pass read to the rule's normalizer, calls the workflow the product handed
// in, writes the graph and the normalized data back into SQLite at the end, and
// hands the workflow's matches to ESLint for the file it asked about.
//
// There is no second controller and no branch of its own: the rule's own
// filter, match and decision-maker live in its workflow, never here.
// `createSharedRule` is the Singleton: one workflow per process and
// configuration, however many files ESLint opens.

import { resolveConfig } from "@md-code/eslint-plugin/config";
import { installFailureHandler, reportFailure } from "@md-code/eslint-plugin/error-handler";
import { index, lintedFiles, save, scopeOf } from "@md-code/eslint-plugin/index/worker";
import type { IndexedScope, RuleSpec } from "@md-code/eslint-plugin/index/worker";
import { flushMeasurements, measure, messagesFor } from "@md-code/eslint-plugin/report/cli";
import type { EslintMessage, RuleReport } from "@md-code/eslint-plugin/report/cli";
import { canonicalRoot, relativePathOf } from "@md-code/utils/fs";

import type { BaseRuleConfig, ProductRulePlugin } from "./types";

/** What ESLint needs from a rule; passed beside the plugin. */
export type RuleMeta = { readonly id: string; readonly description: string; readonly messages: Readonly<Record<string, string>> };
/** The hooks of a product that no batch has cut into the plugin yet; each later batch deletes one. */
export type Uncut<TConfig extends BaseRuleConfig, TReport extends RuleReport> = {
	readonly defaults: TConfig;
	readonly workflow: (indexed: IndexedScope, config: TConfig) => TReport;
	readonly files?: (input: { readonly root: string; readonly config: TConfig }) => readonly string[];
};

/** The slice of ESLint's rule context the controller reads. */
export type RuleContext = {
	readonly options?: readonly unknown[];
	readonly cwd?: string;
	readonly filename?: string;
	readonly physicalFilename?: string;
	getFilename?: () => string;
	report: (message: EslintMessage) => void;
};

/** An ESLint rule as the controller builds it. */
export type EslintRule = {
	readonly meta: Readonly<Record<string, unknown>>;
	create(context: RuleContext): Record<string, () => void>;
};

/**
 * One run of a product's workflow: the files ESLint answers for this rule plus
 * the files the rule names itself, the scope through `fs`, the index through
 * `index/worker` (stored when it covers the files, built when it does not), the
 * rule's normalizer on every file the pass read, and the graph and normalized
 * data written back at the end. The index is written even when the workflow
 * throws, so a failed report does not throw away a pass.
 */
const runOnce = <TConfig extends BaseRuleConfig, TReport extends RuleReport>(
	descriptor: ProductRulePlugin<TConfig>,
	meta: RuleMeta,
	uncut: Uncut<TConfig, TReport>,
	root: string,
	config: TConfig,
): TReport => {
	const linted = lintedFiles({ root, ruleId: meta.id });
	const extra = uncut.files === undefined ? [] : uncut.files({ root, config });
	const scope = scopeOf({ root, files: [...linted, ...extra], canon: extra, aliases: config.aliases, tsconfig: config.tsconfig });
	const rule: RuleSpec = {
		id: meta.id,
		normalizers: descriptor.normalizers,
		batchSize: config.memory.batchSize,
		hashChars: config.index.hashChars,
	};
	const indexed = index({ scope, rule, progress: { tool: meta.id, enabled: config.progress } });
	try {
		return measure("rule.workflow", () => uncut.workflow(indexed, config));
	} finally {
		save(indexed, rule);
		flushMeasurements();
	}
};

/** One workflow's report, held for the process and the configuration it ran under. */
const runs = new Map<string, RuleReport>();

const runKey = (id: string, root: string, options: unknown): string => `${id}\u0000${root}\u0000${JSON.stringify(options)}`;

const fileOf = (context: RuleContext): string => String(context.physicalFilename ?? context.filename ?? context.getFilename?.() ?? "");

/** The listener that reports this file's matches: one workflow per run, reported synchronously. */
const listenersFor = (context: RuleContext, root: string, report: RuleReport): Record<string, () => void> => ({
	"Program:exit": (): void => {
		try {
			for (const message of messagesFor(report, relativePathOf(root, fileOf(context)))) context.report(message);
		} catch (error) {
			reportFailure(error);
		}
	},
});

/** The ESLint rule of one product: its declaration, what ESLint reads, and the hooks no batch has cut yet. */
export const createSharedRule = <TConfig extends BaseRuleConfig, TReport extends RuleReport>(
	descriptor: ProductRulePlugin,
	meta: RuleMeta,
	uncut: Uncut<TConfig, TReport>,
): EslintRule => {
	installFailureHandler();

	return {
		meta: {
			type: "problem",
			docs: { description: meta.description },
			schema: [descriptor.config.schema],
			messages: { ...meta.messages },
			defaultOptions: [uncut.defaults],
		},
		create(context: RuleContext): Record<string, () => void> {
			const root = canonicalRoot(String(context.cwd ?? process.cwd()));
			const raw = context.options?.[0];
			const key = runKey(meta.id, root, raw);
			let report = runs.get(key);
			if (report === undefined) {
				// The ONE synchronous resolution of this configuration: the shared
				// Value Object validates the raw options and answers the copy the
				// workflow reads. One initialisation per process and configuration.
				const config = resolveConfig(uncut.defaults, descriptor.config.schema, raw);
				// The run is synchronous: ESLint 9.39 drops a message reported
				// after `create` returns, so the workflow runs now and its
				// matches are reported from this same turn.
				report = runOnce(descriptor, meta, uncut, root, config);
				runs.set(key, report);
			}

			return listenersFor(context, root, report);
		},
	};
};

export type { IndexedFile, IndexedScope, NormalizedFile, RuleSpec } from "@md-code/eslint-plugin/index/worker";
export type { RuleReport } from "@md-code/eslint-plugin/report/cli";
