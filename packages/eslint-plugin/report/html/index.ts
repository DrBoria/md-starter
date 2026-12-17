"use strict";

// THE OVERVIEW PAGE, WRITTEN FROM ONE PLACE — a Gateway from what a rule knows
// to the one file a reader opens. Every md-code rule that has a page brings what
// is its own: the payload, the page title, the id the page's script reads the
// payload by, and where its compiled bundle is read from. This module brings the
// three steps every one of them would otherwise repeat: render, write, say so.
//
// The payload is written IN PIECES, never as one string: `JSON.stringify(data)`
// is a string the size of the whole report held beside the data it was made
// from, and the peak of the two is what a large project died of. Each record is
// serialized on its own and handed to the writer. The bytes are the bytes
// `JSON.stringify` produces — same keys in the same order, no spaces,
// `undefined` members skipped — so a caller may still ask for one string.

import { closeSync, mkdirSync, openSync, renameSync, rmSync, writeSync } from "node:fs";
import * as path from "node:path";

import { logError } from "@md-code/eslint-plugin/report/cli";

/** What the page is built from: the data, the compiled script, and the two names the page's own script reads. */
export type PageParts = {
	/** The payload the page reads: plain JSON, or an object whose big members are lists (`length` and `at(i)`). */
	data: unknown;
	/** The compiled page script, as text. Each rule reads its own bundle and hands it over. */
	bundle: string;
	/** The `<title>` of the page, the rule's own words. */
	title: string;
	/** The `id` of the `<script type="application/json">` the page's script reads. */
	payloadId: string;
};

const escapeForScript = (text: string): string => text.replace(/<\/script/gi, "<\\/script");

// AN ARRAY IS NOT REQUIRED, A LIST IS: a member that answers `length` and
// `at(i)` is walked the same way, which is how a page whose records live on
// disk is serialized without ever holding the array of them.
const isList = (value: unknown): value is readonly unknown[] | { length: number; at(index: number): unknown } =>
	Array.isArray(value) ||
	(value !== null &&
		typeof value === "object" &&
		typeof (value as { length?: unknown }).length === "number" &&
		typeof (value as { at?: unknown }).at === "function");

/** The JSON of a value, piece by piece — the bytes of `JSON.stringify`, never one string. */
function* jsonChunks(value: unknown): Generator<string> {
	if (isList(value)) {
		yield "[";
		const list = Array.isArray(value) ? null : value;
		const length = Array.isArray(value) ? value.length : list.length;
		for (let i = 0; i < length; i += 1) {
			if (i > 0) yield ",";
			const item = list ? list.at(i) : value[i];

			// An element JSON cannot express is `null` inside an array, exactly as `JSON.stringify` writes it.
			yield* jsonChunks(item === undefined ? null : item);
		}
		yield "]";

		return;
	}
	if (value !== null && typeof value === "object") {
		// A value with its own `toJSON` is a leaf: a Date or a typed record serializes the way `JSON.stringify` would.
		if (typeof (value as { toJSON?: unknown }).toJSON === "function") {
			yield JSON.stringify(value);

			return;
		}
		yield "{";
		let first = true;
		for (const key of Object.keys(value)) {
			// A key JSON cannot express is omitted, exactly as `JSON.stringify` omits it.
			if ((value as Record<string, unknown>)[key] === undefined) continue;
			yield first ? `${JSON.stringify(key)}:` : `,${JSON.stringify(key)}:`;
			first = false;
			yield* jsonChunks((value as Record<string, unknown>)[key]);
		}
		yield "}";

		return;
	}
	const text = JSON.stringify(value);
	yield text === undefined ? "null" : text;
}

/**
 * The page, piece by piece: the head, the payload (one escaped piece per
 * record — a `</script` can only occur inside a piece, never across two), the
 * bundle, the tail. The pieces joined are the whole page.
 */
export function pagePartsOf(parts: PageParts): Generator<string> {
	const head = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${parts.title}</title>
</head>
<body>
<div id="root"></div>
<script type="application/json" id="${parts.payloadId}">`;

	function* all(): Generator<string> {
		yield head;
		for (const chunk of jsonChunks(parts.data)) yield escapeForScript(chunk);
		yield `</script>
<script>${escapeForScript(parts.bundle)}</script>
</body>
</html>
`;
	}

	return all();
}

/** The whole page as one string, for a caller that has nowhere to stream to (a test, a preview). */
export function renderPage(parts: PageParts): string {
	return [...pagePartsOf(parts)].join("");
}

/**
 * Write the page to `outPath`, atomically: the pieces go to a temporary file
 * beside it, and the file is moved into place only when every piece is
 * written — a reader never opens a half page, and a failure leaves no file.
 */
export function writePage(outPath: string, parts: PageParts): { path: string; bytes: number } {
	const abs = path.resolve(outPath);
	mkdirSync(path.dirname(abs), { recursive: true });
	const tmp = `${abs}.${process.pid}.tmp`;
	const fd = openSync(tmp, "w");
	let bytes = 0;
	let failed: unknown = null;
	try {
		for (const chunk of pagePartsOf(parts)) {
			// `writeSync` of a string takes the position before the encoding; `null` = write at the current end.
			const written = writeSync(fd, chunk, null, "utf8");
			if (written < Buffer.byteLength(chunk, "utf8")) throw new Error(`the page could not be written whole: ${tmp}`);
			bytes += written;
		}
	} catch (error) {
		failed = error;
	} finally {
		closeSync(fd);
	}
	// A page that could not be written whole leaves nothing behind: not a half file, not its temporary one.
	if (failed !== null) {
		rmSync(tmp, { force: true });
		throw failed;
	}
	renameSync(tmp, abs);

	return { path: abs, bytes };
}

/** What a rule that writes its page needs from this module, and nothing else. */
export type PageWriter = {
	/** Render the whole page as one string. */
	render: (data: unknown) => string;
	/** Write the page atomically and return where and how big. */
	write: (outPath: string, data: unknown) => { path: string; bytes: number };
};

/** The page writer of one rule: its title, its payload id and its bundle, bound once. */
export function pageWriterOf(rule: Omit<PageParts, "data">): PageWriter {
	const of = (data: unknown): PageParts => ({ ...rule, data });

	return { render: (data) => renderPage(of(data)), write: (outPath, data) => writePage(outPath, of(data)) };
}

/** The one sentence a page that could not be written is reported in. */
export const PAGE_WRITE_FAILED = "the overview page could not be written";

/**
 * Write the page when a path is configured, and say so — once, on stderr, the
 * way every failure of these rules is said — when it could not be. `false` or
 * `null` writes nothing and says nothing: that is the rule's choice, not a
 * failure. The lint goes on either way: the page is a courtesy, the matches
 * are the result.
 */
export function writeOverview(outPath: string | false | null, writer: PageWriter, data: unknown): string | null {
	if (!outPath) return null;
	try {
		return writer.write(outPath, data).path;
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error ?? "");
		logError(reason ? `${PAGE_WRITE_FAILED} (${outPath}): ${reason}` : `${PAGE_WRITE_FAILED} (${outPath})`);

		return null;
	}
}
