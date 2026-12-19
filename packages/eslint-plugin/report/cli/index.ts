"use strict";

// packages/eslint-plugin/report/cli/index.ts — the single CLI output (§1.2:
// "the single CLI (context.report)"), part of "interception and classification of Saga failures,
// WAL quick_check, the single CLI (context.report) and the atomic HTML output".
//
// The only module of the package that writes to the console/ESLint: the rule's message
// leaves only through `context.report`. Domain-blind: not a single product name.
// The plugin has no base configuration (§1.1): the progress pace and other values from
// the old `config/` do not arrive — the progress has no default intervals.

import type { DiagnosticReportItem } from "../../rule/types";

/**
 * The slice of the rule's `context` needed for emitting: only `report`. `programNode` —
 * the node the message is attached to; the `context` itself is needed for nothing else.
 */
export type EmitterContext = {
	readonly report: (violation: {
		readonly node: unknown;
		readonly messageId: string;
		readonly data?: Readonly<Record<string, unknown>>;
		readonly loc: {
			readonly start: { readonly line: number; readonly column: number };
			readonly end: { readonly line: number; readonly column: number };
		};
	}) => void;
};

/**
 * §1.4, step 6: "ESLint → context.report() per file" — every diagnostic of the session
 * leaves into ESLint at the place where it is named. `create-saga-rule` calls this
 * function on each file of the run; inline reports in the rule no longer exist — this is
 * the report itself, in the single place of the package.
 *
 * `endLine`/`endColumn` unset — the end coincides with the beginning (`end: { line, column }`).
 * `report` is called per number of items — exactly one message per diagnostic.
 */
export const emitCliDiagnostics = (
	context: EmitterContext,
	programNode: unknown,
	items: readonly DiagnosticReportItem[],
): void => {
	for (const item of items) {
		context.report({
			node: programNode,
			messageId: item.messageId,
			data: item.data,
			loc: {
				start: { line: item.line, column: item.column },
				end:
					item.endLine !== undefined && item.endColumn !== undefined
						? { line: item.endLine, column: item.endColumn }
						: { line: item.line, column: item.column },
			},
		});
	}
};
