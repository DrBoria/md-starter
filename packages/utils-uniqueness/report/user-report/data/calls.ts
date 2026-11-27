"use strict";

// Nested diffs: "why is this piece identical?"
//
// A duplicate body usually calls the same helpers as its twin — and a reader
// staring at two identical `if` blocks wants to open the helper and see whether
// THAT is identical too. This module answers it: every call inside one side that
// also exists in the other side's file becomes an EXPANSION, a full diff of the
// two callees, attached to the row where the call happens.
//
// Depth is one. An expansion of an expansion would turn one pair into a tree the
// size of the codebase; the reader can open the callee as its own pair from the
// findings list if they need to keep going.

import * as path from "node:path";

// The regex, the keyword list and the expansion cap are vocabulary, not logic.
import { CALL_SITE_RE, CALL_KEYWORDS, MAX_EXPANSIONS } from "@md-code/utils-uniqueness/constants.js";

const calledNames = (text) => {
	const names = new Set();
	for (const match of String(text ?? "").matchAll(CALL_SITE_RE)) {
		const name = match[1];
		if (!CALL_KEYWORDS.has(name)) names.add(name);
	}

	return [...names];
};

// Index of every parsed function, by file: `relPath -> Map<name, entries[]>`.
// The list is a list because a name is not unique inside a file — two anonymous
// arrows on the same line share a name — and the report must be able to resolve
// the exact one a place names.
const buildIndex = (candidates) => {
	const index = new Map();
	for (const candidate of candidates ?? []) {
		if (!candidate.path || !candidate.name) continue;
		if (!index.has(candidate.path)) index.set(candidate.path, new Map());
		const byName = index.get(candidate.path);
		const entry = {
			line: candidate.line,
			endLine: candidate.endLine ?? candidate.line,
			column: candidate.column ?? null,
		};
		const list = byName.get(candidate.name);
		if (list) list.push(entry);
		else byName.set(candidate.name, [entry]);
	}

	return index;
};

// The entry that matches a place: the exact column first (two anonymous arrows
// on one line share a name), then the line, then the first declaration — the
// first wins for overloads, which resolve to the same body.
const entryOf = (index, place) => {
	if (!index || !place?.path || !place?.name) return null;
	const list = index.get(place.path)?.get(place.name);
	if (!list || list.length === 0) return null;
	if (place.column != null) {
		const exact = list.find((entry) => entry.column === place.column);
		if (exact) return exact;
	}
	if (place.line != null) {
		const byLine = list.find((entry) => entry.line === place.line);
		if (byLine) return byLine;
	}

	return list[0];
};

const spanFor = (index, relPath, name, source, repoRoot) => {
	const entry = index.get(relPath)?.get(name)?.[0];
	if (!entry) return null;

	return source.spanOf(path.resolve(repoRoot, relPath), entry.line, entry.endLine);
};

// Every call that resolves on BOTH sides becomes an expansion with its own diff.
const expansionsFor = ({ leftPath, rightPath, leftText, index, source, repoRoot, diff }) => {
	if (!leftPath || !rightPath || leftPath === rightPath) return [];
	const out = [];
	for (const name of calledNames(leftText)) {
		if (out.length >= MAX_EXPANSIONS) break;
		const left = spanFor(index, leftPath, name, source, repoRoot);
		const right = spanFor(index, rightPath, name, source, repoRoot);
		if (!left || !right) continue;
		const compared = diff.diffSpans(left, right);
		if (compared.counts.added === 0 && compared.counts.removed === 0 && compared.counts.changed === 0) {
			// Identical callees are the whole point: keep them, flagged, so the
			// reader can see that the sameness continues one level down.
			out.push({ name, identical: true, left, right, rows: compared.rows, counts: compared.counts });
			continue;
		}
		out.push({ name, identical: false, left, right, rows: compared.rows, counts: compared.counts });
	}

	return out.sort((a, b) => Number(b.identical) - Number(a.identical) || a.name.localeCompare(b.name));
};

export { buildIndex, entryOf, calledNames, expansionsFor };
