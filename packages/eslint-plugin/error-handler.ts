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

import { failureText, logError } from "./report/cli";

const announced = new Set<string>();

/** Announce a failure once. Returns the sentence so the caller can reuse it. */
export const reportFailure = (error: unknown): string => {
	const text = failureText(error).trim();
	if (text === "" || announced.has(text)) return text;
	announced.add(text);
	logError(text);

	return text;
};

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

export { failureText };
