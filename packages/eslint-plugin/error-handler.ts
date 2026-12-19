"use strict";

// THE GLOBAL ERROR HANDLER OF THE ESLINT EXTENSION — the Gateway every failure
// that escapes a rule passes through. A failure is announced ONCE, on stderr, in
// the words the caller handed over; the same sentence is never printed twice in
// one process. The line is written by `report/cli`, the one module that owns
// console output; this file only decides that it is written in the moment the
// failure happens, not when ESLint formats its report after the last file.
//
// Loading this module installs the process handlers, so the root of the
// extension imports it once and every rule is covered.
//
// Does NOT depend on `config/` (§1.1: the plugin has no base configuration) nor on
// `report/cli`: the failure text belongs to this module. The WAL
// `quick_check` (§1.2) lives here as `walQuickCheck` — `storage/` has none.

import type { DatabaseSync } from "node:sqlite";

/**
 * Reduce a thrown value to one line: `Error` gives its `message`, everything else
 * — `String`; for `null`/`undefined`/`""` — an empty string.
 */
export const failureText = (error: unknown): string => (error instanceof Error ? error.message : String(error ?? ""));

/** Write one line to stderr, synchronously — an async worker stream would lose it. */
const logError = (text: string): void => {
	const line = text.trim();
	if (line !== "") process.stderr.write(`${line}\n`);
};

const announced = new Set<string>();

/** Announce a diagnostic line once (stderr). Returns the text so the caller can reuse it. */
export const reportDiagnostic = (message: string): string => {
	const text = message.trim();
	if (text === "" || announced.has(text)) return text;
	announced.add(text);
	logError(text);

	return text;
};

/** Announce a failure once. Returns the sentence so the caller can reuse it. */
export const reportFailure = (error: unknown): string => reportDiagnostic(failureText(error));

/** One run, one slate: forget what was already announced. */
export const resetFailures = (): void => {
	announced.clear();
};

let installed = false;

/**
 * Install the process-level handlers — ONCE per process. A failure that escapes
 * a rule (not only a config error the rule catches) is announced by the same
 * one line, and the process ends non-zero instead of dying with an unhandled
 * stack.
 */
export const installFailureHandler = (): void => {
	if (installed) return;
	installed = true;
	process.on("uncaughtException", (error: unknown) => {
		reportFailure(error);
		process.exitCode = 1;
	});
	process.on("unhandledRejection", (reason: unknown) => {
		reportFailure(reason);
		process.exitCode = 1;
	});
};

installFailureHandler();

/**
 * §1.4, create-saga-rule.ts block: `withSagaErrorHandler(namespace, context, work)`.
 * Wrapper of one step of the saga run: execute `work()`; on an exception —
 * pass it to `reportFailure` (announced once, in the words
 * the caller gave), do NOT let the saga break ESLint. The exception is not re-thrown:
 * the run continues, but the failure is fixed (the handler sets exitCode).
 *
 * On success — returns the result of `work()`. On failure — `undefined`.
 *
 * `namespace` and `context` are the document's signature: the failure is bound to the
 * run's namespace (the report text already carries it) and to the file that
 * `createSagaRule` was processing; the parameters themselves are not used here, so they
 * are named with `_` — they remain in the package's contract.
 */
export const withSagaErrorHandler = <T>(_namespace: string, _context: unknown, work: () => T): T | undefined => {
	try {
		return work();
	} catch (error) {
		reportFailure(error);
		return undefined;
	}
};

/**
 * §1.2 classification of a failure that belongs to the atomic HTML report write:
 * the Saga keeps its CLI diagnostics, and the write failure is announced once on
 * stderr instead of being swallowed or aborting the run.
 */
export const reportHtmlWriteFailure = (outPath: string, error: unknown): void => {
	reportFailure(`report/html write failed: ${outPath}: ${failureText(error)}`);
};

/**
 * The WAL `quick_check` (§1.2: "WAL quick_check check"). On an opened DB
 * `PRAGMA quick_check` runs; on a corrupted journal the line differs from
 * `"ok"`. The return is `{ ok, message }` without an exception: the caller decides what to
 * do about it. It is checked by the run session when opening and
 * closing the DB; `storage/` has no check — it is not duplicated.
 */
export const walQuickCheck = (db: DatabaseSync): { readonly ok: boolean; readonly message: string | null } => {
	try {
		const row = db.prepare("PRAGMA quick_check;").get() as { readonly quick_check?: unknown } | undefined;
		const message = typeof row?.quick_check === "string" ? row.quick_check : "";
		return message === "ok" ? { ok: true, message: null } : { ok: false, message: message || "quick_check returned no 'ok' row" };
	} catch (error) {
		return { ok: false, message: failureText(error) };
	}
};
