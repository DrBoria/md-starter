"use strict";

// ── ONE RIBBON PER SCORED FACT ─────────────────────────────────────────────
//
// A member row pairs on SEVERAL facts: its key on the name and on the type
// written after that name's colon. The decision scores each fact separately, so
// the board must DRAW each fact separately — otherwise a name that agrees 100%
// carries the 50% a differing TYPE earned, and the type itself is invisible.
//
// This module is the ONE place that turns a row + its per-side fact data
// (`{ name, type, line }`) + the raw source lines into one link per fact with
// EXACT character spans. It is domain-blind: the caller names the facts and
// their degrees (the splitter never recomputes semantics — it only places what
// the decision already scored), and passes the two source spans as raw lines.
//
// The two anchors a fact can name:
//
//   name  the identifier as written on the declaration line (inside the quotes
//         when it is a quoted object key)
//   type  the text AFTER the key's colon — the written type, or the whole
//         written expression when the canonical type is not literally present
//
// Every anchor is a `{ line, from, to }` span, so code-diff paints exactly the
// characters compared instead of re-searching a word.

export type FactAnchor = "name" | "type";

/** The per-side facts a row carries. `line` is the declaration line the parser
 *  reported (absolute in the file the span was read from). */
export interface FactSide {
	readonly name?: string;
	readonly type?: string;
	readonly line?: number;
}

export interface FactRow {
	readonly name: string;
	readonly left: FactSide | null;
	readonly right: FactSide | null;
}

/** One scored fact of a row. The splitter places it; it does not judge it. */
export interface FactSpec {
	/** Fact id — used in the connection id, never compared. */
	readonly fact: string;
	/** Which written range the fact anchors on. */
	readonly anchor: FactAnchor;
	/** Caption word the caller wants printed (`key`, `key type`). */
	readonly label: string;
	/** Agreement the decision scored: 1 = full, a fraction = partial. */
	readonly degree: number;
	/** Both sides declare the member; false = one side only (unique stub). */
	readonly shared: boolean;
}

/** The raw lines of one compared side, as the report read them. */
export interface SourceSpan {
	readonly startLine?: number;
	readonly lines: readonly string[];
}

/** The link end code-diff resolves into a ribbon anchor. */
export interface FactLinkEnd {
	readonly name: string;
	readonly key?: string;
	readonly line?: number;
	readonly from?: number;
	readonly to?: number;
}

/** The link shape every report hands to code-diff's `resolveLanes`. */
export interface FactLink {
	readonly connectionId: string;
	readonly label: string;
	readonly tone: "same" | "differs";
	readonly leftColumn: string;
	readonly rightColumn: string;
	readonly left: FactLinkEnd | null;
	readonly right: FactLinkEnd | null;
}

export interface FactColumns {
	readonly left?: string;
	readonly right?: string;
}

const escapeRe = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The key token of a class member / object entry: quoted or bare, an optional
// `?`, followed by its colon. A bare occurrence must not be a fragment of a
// longer word (`lineIndex` must not match inside `lineIndexCache`).
const keyPattern = (key: string): RegExp =>
	new RegExp(`(?:"${escapeRe(key)}"|'${escapeRe(key)}'|(?<![\\w$])${escapeRe(key)}(?![\\w$]))\\??\\s*:`);

/** The position JUST AFTER a key's colon in ONE raw line, or null. */
export const colonOfKey = (key: string, line: string): number | null => {
	const match = keyPattern(key).exec(line);
	if (!match) return null;
	const colon = match[0].lastIndexOf(":");

	return match.index + colon + 1;
};

export interface Cursor {
	line: number;
	col: number;
}

/** Find an object entry's key at or after the cursor in the raw (span-relative)
 *  lines; return the position JUST AFTER its colon — the value lives there,
 *  not at the key itself. Generic: any keyed entry, any span. */
export const findKeyColon = (key: string, lines: readonly string[], cursor: Cursor): { line: number; col: number } | null => {
	for (let i = cursor.line; i < lines.length; i += 1) {
		const line = lines[i] ?? "";
		const from = i === cursor.line ? cursor.col : 0;
		const colon = colonOfKey(key, line.slice(from));
		if (colon !== null) return { line: i, col: from + colon };
	}

	return null;
};

/** The raw text of an absolute line inside a span, or null when the line is
 *  outside the span (or the span was not read). */
const lineText = (span: SourceSpan | null | undefined, line: number): string | null => {
	if (!span || !Array.isArray(span.lines)) return null;
	const at = line - (span.startLine ?? 1);
	const text = span.lines[at];

	return typeof text === "string" ? text : null;
};

/** The declaration line of one side: the parser's line when it has one, else
 *  the first line in the span where the member is written as a key. A parser
 *  that reports no line (an object literal read from a `t.model` call) still
 *  gets its fact anchored on the range it was scored on. */
const declarationLine = (side: FactSide, span: SourceSpan | null | undefined): number | null => {
	if (!span || !Array.isArray(span.lines)) return side.line ?? null;
	if (side.line !== undefined && lineText(span, side.line) !== null) return side.line;
	const name = String(side.name ?? "");
	if (name === "") return side.line ?? null;
	const start = span.startLine ?? 1;
	for (let i = 0; i < span.lines.length; i += 1) {
		const line = span.lines[i];
		if (typeof line === "string" && colonOfKey(name, line) !== null) return start + i;
	}

	return side.line ?? null;
};

interface WrittenRange {
	readonly from: number;
	readonly to: number;
}

/** The identifier range: inside the quotes for a quoted key, the whole word
 *  otherwise. */
const identifierSpan = (name: string, line: string): WrittenRange | null => {
	if (!name) return null;
	const quoted = new RegExp(`(["'])${escapeRe(name)}\\1`).exec(line);
	if (quoted) return { from: quoted.index + 1, to: quoted.index + 1 + name.length };
	const bare = new RegExp(`(?<![\\w$])${escapeRe(name)}(?![\\w$])`).exec(line);

	return bare ? { from: bare.index, to: bare.index + name.length } : null;
};

/** The type range: the text AFTER the key's colon. The canonical type wins
 *  when it is written literally; otherwise the whole written expression after
 *  the colon is the type (a normalized/inferred spelling still points at the
 *  declaration it came from). */
const typeSpan = (key: string, type: string, line: string): WrittenRange | null => {
	const colon = colonOfKey(key, line);
	if (colon === null) return null;
	const after = line.slice(colon);
	const lead = after.length - after.trimStart().length;
	const start = colon + lead;
	const text = String(type ?? "").trim();
	if (text) {
		const at = line.indexOf(text, start);
		if (at >= 0) return { from: at, to: at + text.length };
	}
	const tail = line.slice(start).replace(/[\s,;]+$/, "");

	return tail === "" ? null : { from: start, to: start + tail.length };
};

const spanOf = (side: FactSide, fact: FactSpec, rowName: string, span: SourceSpan | null | undefined): { readonly line: number; readonly from: number; readonly to: number } | null => {
	const line = declarationLine(side, span);
	if (line === null) return null;
	const text = lineText(span, line);
	if (text === null) return null;
	const found = fact.anchor === "type" ? typeSpan(String(side.name ?? rowName), String(side.type ?? ""), text) : identifierSpan(String(side.name ?? rowName), text);

	return found === null ? null : { line, from: found.from, to: found.to };
};

const labelOf = (fact: FactSpec): string => (fact.degree >= 1 ? fact.label : `${fact.label} · ${Math.round(fact.degree * 100)}%`);

const endOf = (side: FactSide | null, fact: FactSpec, rowName: string, span: SourceSpan | null | undefined): FactLinkEnd | null => {
	if (!side) return null;
	const written = fact.anchor === "type" ? String(side.type ?? "") : String(side.name ?? "");
	const name = written === "" ? String(side.name ?? rowName) : written;
	const at = spanOf(side, fact, rowName, span);
	const line = at === null ? side.line : at.line;

	return {
		name,
		key: `${fact.fact}:${rowName}`,
		...(line === undefined ? {} : { line }),
		...(at === null ? {} : { from: at.from, to: at.to }),
	};
};

/**
 * One link per FACT of a row, each anchored on the exact range the fact was
 * scored on. Name and type are separate links with separate degrees, so a
 * partial duplicate shows WHICH fact is partial — and the fact that agrees
 * fully prints no percent of its own.
 *
 * A one-sided member keeps only the end it owns; the absent side stays null so
 * code-diff draws a stub instead of borrowing the present end's anchor.
 */
export const factLinks = (
	row: FactRow,
	facts: readonly FactSpec[],
	spans: { readonly left?: SourceSpan | null; readonly right?: SourceSpan | null } = {},
	columns: FactColumns = {},
): FactLink[] => {
	const leftColumn = columns.left ?? "0";
	const rightColumn = columns.right ?? "1";
	const links: FactLink[] = [];
	for (const fact of facts) {
		const left = endOf(row.left, fact, row.name, spans.left);
		const right = endOf(row.right, fact, row.name, spans.right);
		if (left === null && right === null) continue;
		links.push({
			connectionId: `same:${fact.fact}:${row.name}`,
			label: fact.shared ? labelOf(fact) : fact.label,
			tone: fact.shared ? "same" : "differs",
			leftColumn,
			rightColumn,
			left,
			right,
		});
	}

	return links;
};
