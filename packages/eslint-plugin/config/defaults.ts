"use strict";

// THE BASE OPTION TREE, AS DATA. Section 1.2/5.1 of the architecture names six
// keys for the shared Value Object — `files`, `aliases`, `tsconfig`,
// `overviewPath`, `concurrency`, `memory` — and this file is their one home:
// the default of every key, the keys whose accepted forms are WIDER than their
// default (a `null` tsconfig, a page that may be `false`), one sentence per key
// for the unknown-key dictionary, and the pacing of a cold run's progress line.
//
// Nothing here runs: `resolveConfig` in `./index` reads these values, validates
// raw options against them and hands back a copy. Nothing is frozen: the
// resolved configuration is an immutable COPY that `structuredClone` accepts.

import type { ImportAlias } from "@md-code/utils/fs/aliases";

import { aliasesSchema } from "./aliases";

/** How many workers of each phase a run may start. */
export type WorkerCounts = { readonly normalizeWorkers: number; readonly matchWorkers: number };

/** What a run plans to spend: the heap in MB, and how many files one ts-morph
 * batch holds before the Project is rebuilt (§2.1). */
export type MemoryBudget = { readonly budgetMb: number; readonly batchSize: number };

/** The shape an index run takes: the fingerprint width of a stored form, and the batch a pass walks at a time. */
export type IndexShape = { readonly hashChars: number };

/** Every key the base config owns, with the value it takes when a config is silent. */
export type BaseOptionValues = {
	readonly files: readonly string[];
	readonly aliases: readonly ImportAlias[];
	readonly tsconfig: string | readonly string[] | null;
	readonly overviewPath: string | false | null;
	readonly concurrency: WorkerCounts;
	readonly memory: MemoryBudget;
	readonly index: IndexShape;
};

/** The base defaults: a product spreads this under its own keys. */
export const baseDefaults: BaseOptionValues = {
	files: [],
	aliases: [],
	tsconfig: null,
	overviewPath: false,
	concurrency: { normalizeWorkers: 2, matchWorkers: 4 },
	memory: { budgetMb: 3072, batchSize: 200 },
	index: { hashChars: 16 },
};

/**
 * The base keys whose ACCEPTED forms are wider than their default value: a
 * schema derived from the default alone would refuse the strings, lists and
 * `null` a configuration legitimately holds.
 */
export const baseShapes: Readonly<Record<string, Record<string, unknown>>> = {
	tsconfig: { anyOf: [{ type: "null" }, { type: "string" }, { type: "array", items: { type: "string" } }] },
	aliases: aliasesSchema(),
	overviewPath: { type: ["boolean", "string", "null"] },
};

/** One sentence per base key (and per nested base key), for the unknown-key dictionary. */
export const baseDescriptions: Readonly<Record<string, string>> = {
	files: "The paths the rule itself names besides the files ESLint lints.",
	aliases: "Import aliases the project declares outside TypeScript, each `{ name, location }`.",
	tsconfig: "The tsconfig imports are resolved under: `null`, one path, or a list of paths.",
	overviewPath: "Where the HTML overview page goes, or `false` for no page.",
	concurrency: "How many normalize and match workers a run may start.",
	"concurrency.normalizeWorkers": "How many ts-morph normalize workers the run starts.",
	"concurrency.matchWorkers": "How many matcher workers the run starts.",
	memory: "The heap an index run may spend, in MB.",
	"memory.budgetMb":
		"The memory budget of an index run in MB; the memory-mapped page limit is on above 2048 and off at or below it.",
	"memory.batchSize": "How many files one ts-morph batch holds before the Project is rebuilt.",
	index: "The shape an index run takes.",
	"index.hashChars": "How many hex characters a stored form's fingerprint carries (§5.4's `form_hash`).",
};

/** How a cold pass's progress line is paced: rewritten at most every interval, averaged over a window. */
export const progressPacing = { intervalMs: 1000, windowMs: 10_000 };
