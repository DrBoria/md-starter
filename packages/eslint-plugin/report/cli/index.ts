"use strict";

// EVERYTHING A RULE SAYS ON THE CONSOLE, IN ONE PLACE — the Data Mapper from a
// match (and its group) to the ESLint message, the progress of a cold pass,
// the one line a failure is announced in, and the measurement of every operation
// that costs time or memory. No other module of this package writes to stderr.

import { writeSync } from "node:fs";

import { PROGRESS } from "@md-code/eslint-plugin/config";
import type { ProgressPoint } from "@md-code/utils/parallelism";
import { heapUsedMb } from "@md-code/utils/process";

/** One problem a rule found: a place and the message id its text lives under. */
export type Match = {
	/** Root-relative POSIX path of the file the match prints in. */
	readonly file: string;
	readonly line: number;
	readonly column: number;
	readonly endLine: number;
	readonly endColumn: number;
	readonly messageId: string;
	readonly data?: Readonly<Record<string, string>>;
	/** The group this match belongs to, when its text is the group's. */
	readonly group?: Group;
};

/** A match's group: a verdict that several matches share. */
export type Group = {
	readonly id: string;
	readonly messageId: string;
	readonly data?: Readonly<Record<string, string>>;
};

/** What a rule's workflow answers: the matches of the whole run, not of one file. */
export type RuleReport = { readonly matches: readonly Match[] };

/** One ESLint report descriptor: where, and under which message id. */
export type EslintMessage = {
	readonly loc: {
		readonly start: { readonly line: number; readonly column: number };
		readonly end: { readonly line: number; readonly column: number };
	};
	readonly messageId: string;
	readonly data?: Readonly<Record<string, string>>;
};

/** A match and its group become the one ESLint message that prints at its place. */
export const messageOf = (match: Match, group?: Group): EslintMessage => ({
	loc: {
		start: { line: match.line, column: match.column },
		end: { line: match.endLine, column: match.endColumn },
	},
	messageId: group?.messageId ?? match.messageId,
	data: group?.data ?? match.data,
});

/** The messages one file of a run reports, in the order the workflow stored them. */
export const messagesFor = (report: RuleReport, file: string): EslintMessage[] =>
	report.matches.filter((match) => match.file === file).map((match) => messageOf(match, match.group));

/** The one sentence a build in progress is reported in. */
export const indexBuilding = (progress?: { done?: number; total?: number } | null): string =>
	progress !== null && progress !== undefined && Number(progress.total) > 0
		? `index is being built — ${progress.done} of ${progress.total}`
		: "index is being built";

/** The one sentence a dead build is reported in. */
export const indexBuildFailed = (reason?: string | null): string =>
	`index build failed — ${reason || "unknown error"}; this file is not checked until it is built`;

/** The one sentence an unusable index is reported in. */
export const indexMisconfigured = (problem: string, tool: string): string =>
	`${tool}: the index is not usable — ${problem}; this file is not checked until it is rebuilt`;

/** The index could not be opened at all. */
export const indexUnopenable = "the index could not be opened";

/** The index is in no state the rule knows. */
export const indexNotReady = "the index is not ready";

/** A duration as a reader writes it: `12 s`, `3 m 05 s`. */
export const elapsedOf = (ms: number): string => {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	if (seconds < 60) return `${seconds} s`;
	const minutes = Math.floor(seconds / 60);

	return `${minutes} m ${String(seconds % 60).padStart(2, "0")} s`;
};

/** One line of a cold pass's progress. */
export const progressLine = (state: {
	tool: string;
	stage: string;
	done: number;
	total: number;
	rate: string;
	windowSeconds: number;
	elapsed: string;
}): string =>
	`${state.tool} index: ${state.stage} — ${state.done} of ${state.total} files · ${state.rate}/s over the last ${state.windowSeconds} s · ${state.elapsed}`;

/** What a pass reports while it works — the shared frame from `@md-code/utils/parallelism`. */
export type ProgressState = ProgressPoint;

/** The progress reporter: one call per report, and `end` when the pass is over. */
export type Progress = ((state: ProgressState) => void) & { end(): void };

/** A stream the progress line may be written to; `process.stderr` when not said. */
type ProgressStream = { write(text: string): unknown };

/** How a progress reporter is built. */
export type ProgressOptions = {
	/** The rule's name: the first word of the line. */
	readonly tool: string;
	/** `false` turns the line off. */
	readonly enabled?: boolean;
	/** Where the line goes; descriptor 2 when not said. */
	readonly stream?: ProgressStream;
	/** How often the line is rewritten. */
	readonly intervalMs?: number;
	/** The window its speed is measured over. */
	readonly windowMs?: number;
	/** The clock; for a test that needs one. */
	readonly now?: () => number;
};

/**
 * The cold pass's progress line: one line on stderr, rewritten in place, that
 * says the stage, how many files are planned and done, the speed of the last
 * window and how long the stage runs. It says nothing when there is nothing to
 * report, and `enabled: false` silences it.
 */
export const createProgress = (options: ProgressOptions): Progress => {
	const stream: ProgressStream = options.stream ?? {
		write(text: string): boolean {
			writeSync(2, text);

			return true;
		},
	};
	const intervalMs = options.intervalMs ?? PROGRESS.intervalMs;
	const windowMs = options.windowMs ?? PROGRESS.windowMs;
	const now = options.now ?? (() => Date.now());
	let open = false;
	let stage = "";
	let lastAt = Number.NEGATIVE_INFINITY;
	let startedAt = 0;
	let samples: { at: number; done: number }[] = [];

	const rateOver = (at: number, done: number): { rate: string; seconds: number } => {
		samples.push({ at, done });
		while (samples.length > 1 && at - samples[0].at > windowMs) samples.shift();
		const first = samples[0];
		const span = at - first.at;
		const rate = span > 0 ? ((done - first.done) * 1000) / span : 0;

		return { rate: rate.toFixed(1), seconds: Math.max(1, Math.round(span / 1000)) };
	};
	const paint = (state: ProgressState, at: number): void => {
		const { rate, seconds } = rateOver(at, state.done);
		stream.write(
			`\r${progressLine({
				tool: options.tool,
				stage: state.stage,
				done: state.done,
				total: state.total,
				rate,
				windowSeconds: seconds,
				elapsed: elapsedOf(at - startedAt),
			})}`,
		);
		open = true;
	};
	const report = (state: ProgressState): void => {
		if (options.enabled === false) return;
		if (!Number.isFinite(state.done) || !Number.isFinite(state.total) || state.total <= 0) return;
		const at = now();
		if (stage !== state.stage) {
			if (state.done >= state.total) return;
			if (open) stream.write("\n");
			stage = state.stage;
			startedAt = at;
			samples = [];
			lastAt = Number.NEGATIVE_INFINITY;
		}
		const finished = state.done >= state.total;
		if (!finished && at - lastAt < intervalMs) return;
		lastAt = at;
		paint(state, at);
	};
	const end = (): void => {
		if (!open) return;
		stream.write("\n");
		open = false;
	};

	return Object.assign(report, { end });
};

/** The sentence a thrown value is written in. */
export const failureText = (error: unknown): string => (error instanceof Error ? error.message : String(error ?? ""));

/** Write one line to stderr, synchronously — a worker's async stream would lose it. */
export const logError = (text: string): void => {
	const line = text.trim();
	if (line !== "") writeSync(2, `${line}\n`);
};

let logging = true;

/** Turn the operation log on or off. Off by default is never implied: a rule may switch it off. */
export const setLogging = (enabled: boolean): void => {
	logging = enabled;
};

/** Whether the operation log is on. */
export const loggingEnabled = (): boolean => logging;

/** What one measured operation costs, accumulated over its calls. */
type Measurement = { name: string; calls: number; durationMs: number; heapMb: number };

const measurements = new Map<string, Measurement>();
const clock = (): number => Number(process.hrtime.bigint() / 1_000_000n);

/**
 * Run one operation and account for it: its duration, the heap it peaked at and
 * how many times it was called. The numbers are written once by
 * {@link flushMeasurements}; nothing is written when logging is off.
 */
export const measure = <T>(name: string, run: () => T): T => {
	if (!logging) return run();
	const started = clock();
	try {
		return run();
	} finally {
		const known = measurements.get(name) ?? { name, calls: 0, durationMs: 0, heapMb: 0 };
		known.calls += 1;
		known.durationMs += clock() - started;
		known.heapMb = Math.max(known.heapMb, heapUsedMb());
		measurements.set(name, known);
	}
};

/** Write every measured operation once, then forget the counters. */
export const flushMeasurements = (): void => {
	if (!logging) return;
	for (const entry of measurements.values()) {
		logError(`md-code ${entry.name}: ${entry.calls} call(s) · ${entry.durationMs.toFixed(1)} ms · ${entry.heapMb} MB heap`);
	}
	measurements.clear();
};
