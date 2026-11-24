"use strict";

// VALUES links: one link per shared value leaf, anchored on the VALUE TEXT as
// written in the source (`25`, `"eu-west-1"`, `true`) — not on the key, which a
// renamed copy changes on every line. Each side's leaf lines are resolved from
// its OWN tree against the raw source span and looked up by the row's own
// per-side path, so a renamed right side anchors on its own rows.

import { wordOf } from "./word";
import { sourceText } from "../../matchers/values/leaf-paths";

const escapeRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The key token of an object entry in a source line: quoted or bare, followed
// by its colon. A bare occurrence must not be a fragment of a longer word.
const keyPattern = (key) => new RegExp(`(?:"${escapeRe(key)}"|'${escapeRe(key)}'|(?<![\\w$])${escapeRe(key)}(?![\\w$]))\\s*:`);

// Find an object entry's key at or after the cursor; return the position JUST
// AFTER its colon — the value lives there, not at the key itself.
const findKeyColon = (key, lines, cursor) => {
	const pattern = keyPattern(key);
	for (let i = cursor.line; i < lines.length; i += 1) {
		const line = lines[i];
		const from = i === cursor.line ? cursor.col : 0;
		const match = pattern.exec(line.slice(from));
		if (match) {
			const colon = match.index + match[0].lastIndexOf(":");

			return { line: i, col: from + colon + 1 };
		}
	}

	return null;
};

// Find a value's text at or after the cursor. A value repeated on one line
// (`["a", "a"]`) advances the column, not the line.
const findValue = (text, lines, cursor) => {
	for (let i = cursor.line; i < lines.length; i += 1) {
		const line = lines[i];
		const from = i === cursor.line ? cursor.col : 0;
		const at = line.indexOf(text, from);
		if (at >= 0) return { line: i, from: at, to: at + text.length };
	}

	return null;
};

// path → the VALUE's span: walk the tree in declaration order, tracking a
// cursor. An object-entry leaf anchors on the value AFTER its key's colon
// (`"7": 7` anchors the second `7`, not the key); an array element keeps the
// running-text behaviour. An unresolved reference has no span at all.
const linesOfLeaves = (tree, span) => {
	const out = new Map();
	if (!tree || !span || !span.lines || !span.lines.length) return out;
	const lines = span.lines.map((line) => String(line));
	const startLine = span.startLine ?? 1;
	const cursor = { line: 0, col: 0 };
	const record = (path, hit) => {
		if (!hit) return;
		out.set(path, { line: startLine + hit.line, from: hit.from, to: hit.to });
		cursor.line = hit.line;
		cursor.col = hit.to;
	};
	const valueText = (node) => sourceText(node.kind === "primitive" ? node.value : node.text);
	const isContainer = (node) => node != null && typeof node === "object" && (node.kind === "array" || node.kind === "object");
	const isLeafValue = (node) => node != null && typeof node === "object" && (node.kind === "primitive" || node.kind === "opaque");
	const visit = (node, prefix) => {
		if (node == null || typeof node !== "object") return;
		if (node.kind === "object") {
			for (const [key, value] of Object.entries(node.entries || {})) {
				const path = prefix ? `${prefix}.${key}` : key;
				const keyAt = findKeyColon(key, lines, cursor);
				if (keyAt) {
					cursor.line = keyAt.line;
					cursor.col = keyAt.col;
				}
				if (isContainer(value)) {
					visit(value, path);
					continue;
				}
				if (!isLeafValue(value)) continue;
				const text = valueText(value);
				if (!text || text === "ƒ") continue;
				record(path, findValue(text, lines, cursor));
			}

			return;
		}
		if (node.kind === "array") {
			(node.items || []).forEach((item, i) => {
				const path = `${prefix}[${i}]`;
				if (isContainer(item)) {
					visit(item, path);
					return;
				}
				if (!isLeafValue(item)) return;
				const text = valueText(item);
				if (!text || text === "ƒ") return;
				record(path, findValue(text, lines, cursor));
			});

			return;
		}
		if (isLeafValue(node)) {
			const text = valueText(node);
			if (text && text !== "ƒ") record(prefix, findValue(text, lines, cursor));
		}
	};
	visit(tree, "");

	return out;
};

const anchorOf = (side, row, lines) => {
	const text = row[side]?.text;
	if (!text) return null;
	// Tree rows carry per-side paths; set rows (enum ↔ union) name the value
	// itself on both sides — the text IS the anchor, no line hint needed.
	const path = (side === "left" ? row.leftPath : row.rightPath) ?? row.name;
	const at = lines.get(path);

	return { name: text, key: `${path}:${side}`, ...(at === undefined ? {} : { line: at.line, from: at.from, to: at.to }) };
};

/** One link per leaf of the Values model, anchored on the value text. A shared
 *  leaf is a duplicate (red): identical text = 100%, paired-but-different text
 *  = 50% (the correspondence holds, the content does not). A leaf on one side
 *  only is unique (green stub). */
const valuesLinks = (model, leftSpan, rightSpan) => {
	if (!model || !model.rows) return [];
	const word = wordOf("values", 1);
	const leftLines = linesOfLeaves(model.leftTree ?? null, leftSpan);
	const rightLines = linesOfLeaves(model.rightTree ?? null, rightSpan);
	const links = [];
	for (const row of model.rows) {
		const left = anchorOf("left", row, leftLines);
		const right = anchorOf("right", row, rightLines);
		if (!left && !right) continue;
		const shared = row.shared === true;
		const degree = row.same ? 1 : 0.5;
		const label = shared ? (degree >= 1 ? word : `${word} · ${Math.round(degree * 100)}%`) : word;
		// A one-sided leaf keeps ONLY its own end: the absent side must not
		// borrow the present end's anchor (that would locate a false twin and
		// hide the inter-line continuation). resolveLanes adds the gap end.
		links.push({ connectionId: `same:value:${row.name}`, label, tone: shared ? "same" : "differs", leftColumn: "0", rightColumn: "1", left, right });
	}

	return links;
};

export { valuesLinks, linesOfLeaves };
