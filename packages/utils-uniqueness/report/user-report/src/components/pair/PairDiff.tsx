"use strict";

import React, { useState } from "react";
import { ThemeProvider } from "styled-components";
import { Board as CodeDiff } from "@md-code/sections/code-diff/board";
import { adaptLegacyBoard } from "@md-code/sections/code-diff/model";
import { nameEvidence } from "./lenses";
import { textOf } from "./model";
import { INK, langOf, tokensOf } from "@md-code/report-shared/syntax";
import { GROUP_WEIGHT, saturate, percentOf } from "../../../../../evidence";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { buildContractTheme } from "./contract-theme";
import { segmentMarksOf } from "../../../data/lane-marks";

// ── THE PAIR, DRAWN BY @md-code/sections code-diff ────────────────────────────
//
// The adapter. It only states FACTS and nothing about drawing:
//   • per row: the line `text`, the character `marks` that carry a shared name,
//     and the item id it holds in each column (`cells`);
//   • per row: whether it is in a band (`group`) and the `tone` it adds.
// The PACKAGE does the rest: `buildConnections` groups consecutive equal-group
// rows into connections, `buildSegments` cuts the text into painted pieces, and
// the board draws columns, corridors, bands, joins and the number plate.
//
// The board reads its palette from the nearest `@md` `ThemeProvider`; the
// contract theme built in ./contract-theme is installed around it below. The
// data tone keys (same/differs/added/removed) ARE that theme's status keys, so
// no tone remap (identity) is needed.

// ONE source of truth for the signature tab: the CORRESPONDENCES of shared names.
// The same picks drive BOTH the ribbons (connections) and the painted marks, so a
// highlighted word is always on a ribbon and a ribbon always joins highlighted
// words. Columns come from the DATA (`pair.columns`, `row.cells`, `byColumn`) and
// are addressed by index — no left/right. Other tabs group rows by their verdict.
// Nothing here words a match: every connection arrives with its label.

// Every character range a lane is about, from the pair's own name sites. The lane's
// OWN ID says what it compares — `same:param:e`, `same:name-word`, `same:prop:name` —
// so a lane underlines the kind of name it is about and nothing else. Nothing is
// searched for in the text: `column` is what the parser reported.
const nameRangesOf = (pair, conn) => {
	const names = pair?.analysis?.signature?.names ?? null;
	if (names === null) return [];
	const common = new Set(names.common ?? []);
	// The words are compared lowercased (that is how the two names were scored), so
	// the words painted are looked up lowercased too: `Plain` IS `plain`, and a name
	// whose every word corresponds paints as ONE range over the whole name.
	const sharedWords = new Set((names.words?.common ?? []).map((word) => String(word).toLowerCase()));
	const [, kind, ...rest] = String(conn.connectionId ?? "").split(":");
	// A lane named after ONE name (`same:param:min`, `same:prop:actions`) marks ONLY
	// that name's ranges — hovering `min` must light the `min` lane, not whichever
	// param lane happens to be first. A lane with NO name in its id (a whole-row
	// category lane) marks every name of its kind on the rows it joins.
	const only = rest.join(":") || null;
	const out = [];

	// THE TEXT OF A ROW, by column and line: what follows a name is what tells two
	// `type` properties apart (`"dom-action"` vs `"domResponse"`).
	const textAt = (column, line) => {
		const row = (pair?.rows ?? []).find((entry) => String(entry.cells?.[column]?.no) === String(line));

		return textOf(row?.cells?.[column]) ?? "";
	};
	// WHAT MAKES TWO RANGES THE SAME NAME, not merely the same word: a property carries its
	// VALUE, everything else carries the name alone. Without the value every `type:` of a
	// block is one name, and the duplicate a reader points at is picked by luck.
	const keyOf = (column, line, from, to, name) => {
		if (kind !== "prop") return String(name);
		const value = /^\s*:\s*([^,}]*)/.exec(textAt(column, line).slice(to))?.[1]?.trim() ?? "";

		return `${name}\u0000${value}`;
	};

	const push = (end, line, from, to, name) => {
		out.push({ column: end.column, line: String(line), from, to, name: String(name), key: keyOf(Number(end.column), line, from, to, name) });
	};
	// WHAT the lane is about, as a range: the declaration form (`function`, `get`,
	// `() =>`) for a function, the word itself for everything else. The position
	// comes with the site — the view never looks for it in the row.
	const rangeOf = (site) => {
		const head = kind === "function" ? site.head : null;
		if (head) return { line: head.line, from: head.column - 1, to: head.columnEnd };

		return { line: site.line, from: site.column - 1, to: site.column - 1 + String(site.name).length };
	};

	for (const end of conn.ends) {
		const column = Number(end.column);
		const sites = names.byColumn?.[column] ?? [];
		const words = names.byColumnWords?.[column] ?? [];
		for (const item of end.items) {
			const line = Number(item);
			if (kind === "name-word") {
				for (const word of words) {
					if (word.line !== line || !sharedWords.has(String(word.name).toLowerCase())) continue;
					push(end, item, word.column - 1, word.column - 1 + String(word.name).length, word.name);
				}

				continue;
			}
			for (const site of sites) {
				if (site.line !== line) continue;
				if (!common.has(site.name)) continue;
				if (kind !== undefined && kind !== "name-word" && site.kind !== kind) continue;
				if (only !== null && site.name !== only) continue;
				const range = rangeOf(site);
				// A declaration form on another row than the id (a multi-line head) is not
				// this id's range: the lane names rows, and only this row's own form paints.
				if (range.line !== line) continue;
				push(end, item, range.from, range.to, site.name);
			}
		}
	}

	// ONE DUPLICATE PER RANGE. Two ranges with the same KEY are the same name written on
	// the two sides, so each is the other's twin — and a hover can light exactly that,
	// instead of the row, the lane, or the first name that happens to match.
	const byKey = new Map();
	for (const range of out) {
		const list = byKey.get(range.key) ?? [];
		list.push(range);
		byKey.set(range.key, list);
	}
	for (const list of byKey.values()) {
		// A name written twice on one side (`type: "domResponse"` in both catch blocks) is
		// still one pair per occurrence: take each side in order and pair them off.
		const sides = new Map();
		for (const range of list) {
			const side = sides.get(range.column) ?? [];
			side.push(range);
			sides.set(range.column, side);
		}
		const columns = [...sides.keys()];
		if (columns.length < 2) continue;
		const [leftColumn, rightColumn] = columns;
		const left = sides.get(leftColumn) ?? [];
		const right = sides.get(rightColumn) ?? [];
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
	}
	// SECOND PASS: BY NAME, IN ORDER. `text: \`Dragged …\`` and `text: \`Scrolled …\`` are the
	// same property twice with different values — the value cannot pair them, but their
	// position in the object can. Without this the duplicate was simply not shown.
	const byName = new Map();
	for (const range of out) {
		if (range.twin !== undefined) continue;
		const list = byName.get(range.name) ?? [];
		list.push(range);
		byName.set(range.name, list);
	}
	for (const list of byName.values()) {
		const sides = new Map();
		for (const range of list) {
			const side = sides.get(range.column) ?? [];
			side.push(range);
			sides.set(range.column, side);
		}
		const columns = [...sides.keys()];
		if (columns.length < 2) continue;
		const left = sides.get(columns[0]) ?? [];
		const right = sides.get(columns[1]) ?? [];
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
	}

	return out.map(({ column, line, from, to, twin }) => (twin === undefined ? { column, line, from, to } : { column, line, from, to, twin }));
};

const correspondencesOf = (pair, key = "connections") => {
	const chosen = new Set();
	const connections = [];

	for (const conn of pair?.[key] ?? []) {
		const marks = conn.marks ?? [];
		// A lane carries the RANGES it is about, so the board can underline the exact
		// occurrence instead of washing the row. The signature lanes name rows and shared
		// names; the ranges of those names come with the pair (`names.sites`), one per
		// end, and are attached here — the page never searches a row for a word.
		const laneMarks = marks.length > 0 ? marks : key === "connections" ? nameRangesOf(pair, conn) : [];
		// ONE LANE, MANY RIBBONS. Every lane carries its correspondence as a SEGMENT
		// LIST, whatever group it belongs to. Each segment is contiguous on both sides,
		// so the board draws a ribbon per segment and the lines BETWEEN two matched rows
		// stay unpainted; where the correspondence diverges it branches.
		//
		// A segment with ONE side empty is green: the same arc, ending in an empty line.
		const segments = Array.isArray(conn.segments) && conn.segments.length > 0 ? conn.segments : null;
		// The builders emit `diff` for a one-sided member; the target board's contract theme
		// names that green status `differs`.
		const tone = conn.tone === "diff" ? "differs" : "same";
		if (segments !== null) {
			// ONE RIBBON, ONLY ITS OWN RANGES. A segment covers its own rows, so its ribbon
			// must carry ONLY the ranges written on those rows — and its twins WITHIN that
			// segment. Copying the lane's whole flat mark list onto every ribbon let a hover
			// on one row light the ranges of every other row in the bundle (the "hover
			// lights the whole bundle" bug). `segmentMarksOf` filters per segment and pairs
			// the segment's own left[k]↔right[k], so the shared plateau stays one wide block
			// while each row's chain is exact.
			const perSegment = segmentMarksOf(laneMarks, segments);
			segments.forEach((segment, index) => {
				// ONE LANE, ONE LABEL. Every ribbon of the lane carries the SAME label text,
				// so no segment after the first is an anonymous thin ribbon.
				const id = segments.length === 1 ? conn.connectionId : `${conn.connectionId}#${index + 1}`;
				// A one-sided member keeps only the end it has: one end is what tells the
				// board to draw the arc into an empty line instead of a corridor.
				const ends = [
					{ column: "0", items: segment.left ?? [] },
					{ column: "1", items: segment.right ?? [] },
				].filter((end) => end.items.length > 0);
				connections.push({ id, tone, label: conn.label, ends, marks: perSegment[index] ?? [] });
				for (const end of ends) for (const item of end.items) chosen.add(`${end.column}\u0000${item}`);
			});
			continue;
		}
		// ONE LANE, ONE RIBBON: the flat mark list IS this lane, so each range on the
		// left pairs with the range on its right. This is not a structure-only rule — a
		// return expression, a type and a construct all correspond range to range.
		const left = marks.filter((mark) => mark.column === "0");
		const right = marks.filter((mark) => mark.column === "1");
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
		connections.push({
			id: conn.connectionId,
			tone,
			label: conn.label,
			ends: conn.ends.map((end) => ({ column: end.column, items: end.items })),
			marks: laneMarks,
		});
		for (const end of conn.ends) for (const id of end.items) chosen.add(`${end.column}\u0000${id}`);
	}

	return { connections, chosen };
};

// Prism says what a piece of text IS (`keyword`, `string`), this table says what
// it looks like. INK is owned by @md-code/report-shared/syntax (one declaration
// shared with eu/cu).
const inkOf = (type) => INK[type] ?? undefined;

// Every mark is a COLUMN RANGE the data already located — `site.column` for a
// whole name, `word.column` for a shared word of a long function name. The view
// never searches the line for a substring; it paints `[from,to)` at a column and
// stops. `byColumnWords[column]` is always an array, and one name can contribute
// 1 word or several.
const marksOf = (row, column, pair, chosen) => {
	const cell = row.cells?.[column];
	if (!cell) return [];

	// A row is addressed by its ID (its line number), never by comparing rows.
	const id = String(cell.no ?? "");
	const { byColumn, byColumnWords, matched } = nameEvidence(pair);
	const marks = [];

	// Shared words of the two names: painted by their own COLUMNS, on both sides,
	// whatever syntax declared the name (`function`, `prop`, `var-decl`).
	for (const word of byColumnWords[column] ?? []) {
		if (word.line === cell.no) marks.push({ from: word.column - 1, to: word.column - 1 + word.name.length });
	}

	for (const site of byColumn[column] ?? []) {
		// A name is painted WHOLE only when the DATA gave it a lane. A name of one side alone
		// is painted by the WORDS it shares (`create` + `Adapter`), never as a match it does
		// not have — `entries` on a row with no `entries` on the other side is not one.
		if (!matched.includes(site.name)) continue;
		// Any other name is painted whole, and only when the DATA put this id into a
		// connection — the id is what decides.
		if (String(site.line) !== id || !chosen.has(`${column}\u0000${id}`)) continue;
		// A FUNCTION lane is about the form (`function`, `get`, `() =>`), not about the
		// name it binds — the name has a lane of its own (`function names`) and is
		// painted by its words. So the range painted here is the one the site hands
		// over, and the name is never the stand-in for it.
		if (site.head) {
			if (String(site.head.line) === id) marks.push({ from: site.head.column - 1, to: site.head.columnEnd });

			continue;
		}
		marks.push({ from: site.column - 1, to: site.column - 1 + site.name.length });
	}

	return marks;
};

// The adapter produces plain ITEMS — one per real line — and nothing else. It
// does not fold, does not hide, does not know the word "fold": the board hides
// whatever takes no part in a connection and folds those runs itself.
const columnOf = (list, index, total, pair, chosen, paint = true, marksAt = null, notesAt = null) => ({
	id: String(index),
	kind: "items",
	// Mirror the RIGHT HALF of the columns (their numbers on the outer edge): works
	// for any N — 2 columns mirror index 1, 4 columns mirror 2 and 3.
	mirrored: index >= Math.ceil(total / 2),
	// A COLUMN LISTS ITS OWN LINES. The pair's rows carry one cell per side, and a row
	// written only on the other side has no cell here: listing it anyway put empty rows in
	// the column — after a fold was opened the left column was half blank, the board was
	// twice as tall as the code, and the rows a lane names fell out of the mounted window,
	// so the lanes never reached the last column.
	items: list
		.filter((row) => row.cells?.[index] != null)
		.map((row) => {
			const id = String(row.cells[index].no);

			return {
				// The id is the LINE NUMBER of this column — the address a connection names.
				id,
				plate: String(row.cells[index].no),
				text: textOf(row.cells[index]),
				// THIS row's own tone, when it breaks the lane it belongs to (`pixels` in a
				// parameter list). No row wash: ribbons + word marks show the comparison.
				tone: pair?.rowTones?.[index]?.[id],
				// `paint: false` is the AST board: it shows AST structure only, so names that
				// belong to the signature group are not marked there. `marksAt` is the payload's
				// own ranges (the construct a structure/flow lane is about) — and the declared
				// names are painted on TOP of them: a shared name is a duplicate in every
				// tab, not only in the signature one.
				marks:
					marksAt === null
						? (paint ? marksOf(row, index, pair, chosen) : [])
						: [...(marksAt(row.cells[index].no) ?? []), ...(paint ? marksOf(row, index, pair, chosen) : [])],
				// The numbers the tab counts with. A RELATIVE position inside the row: the
				// board draws it above the character it stands over, never as a column.
				notes: notesAt === null ? [] : notesAt(id),
			};
		}),
});

// ── THE AST BOARD ──────────────────────────────────────────────────────────
//
// Five columns: code, tree, code (where the two sides intersect), tree, code.
// A row of the tree is a BLOCK — a matched construct (`if`, `call:log`, `var:const`,
// `return`, `func`) — never a leaf: an `Identifier` is part of the piece it sits in.
// `[kind, label, block, kids, start, end, syntax, column, columnEnd, matched]`, where
// `block` is the piece the node belongs to (-1 = a container inside one) and `matched`
// says the node was paired at all.
const SIDES = ["left", "right"];

const buildTree = (node, inherited, counter) => {
	if (!Array.isArray(node)) return null;
	const [kind, , block, kids, start, end, syntax, column, columnEnd, matched] = node;
	const ownBlock = typeof block === "number" ? block : -1;
	const record = {
		id: `n${counter.at}`,
		khind: String(kind),
		kind: String(syntax ?? kind),
		line: String(start ?? ""),
		// The row a MULTI-LINE construct closes on. Its closing bracket is part of the
		// construct, so the lane marks it on that row too — and nowhere in between.
		endLine: typeof end === "number" ? String(end) : null,
		ownBlock,
		block: ownBlock >= 0 ? ownBlock : inherited,
		matched: matched === 1,
		from: typeof column === "number" ? column - 1 : null,
		to: typeof columnEnd === "number" ? columnEnd : null,
		children: [],
	};
	counter.at += 1;
	for (const kid of kids ?? []) {
		const child = buildTree(kid, record.block, counter);
		if (child) record.children.push(child);
	}

	return record;
};

const astRootOf = (pair, side) => buildTree(pair?.analysis?.ast?.[SIDES[side]] ?? null, -1, { at: 0 });

const eachNode = (node, visit) => {
	if (!node) return;
	visit(node);
	for (const child of node.children) eachNode(child, visit);
};

/** One tree row per block: the construct's own syntax name, as the parser reported it.
 *  `indent` is how deep the construct sits in the tree, so a nested piece (`if` inside
 *  `func`) reads indented under its parent even before any hover. */
const astItemsOf = (pair, side) => {
	const rows = [];
	const root = astRootOf(pair, side);
	const walk = (node, depth) => {
		if (!node) return;
		if (node.ownBlock >= 0) rows.push({ id: node.id, text: node.kind, line: node.line === "" ? undefined : node.line, indent: depth });
		for (const child of node.children) walk(child, node.ownBlock >= 0 ? depth + 1 : depth);
	};
	walk(root, 0);

	return rows;
};

/**
 * What the AST group actually MATCHED: one row per block, with the piece it is, the
 * nodes it covers and what it is worth. The rows come from the data (`ast.blocks`),
 * so the caption and the verdict count the same blocks.
 *
 * The pieces that were compared and did NOT correspond (`ast.unmatched`) get a row too,
 * with no number: they are in no percentage, and a board that lists their rows in the
 * tree while the middle column says nothing left them dangling.
 */
export const astMatchOf = (pair) =>
	[
		...(pair?.analysis?.ast?.blocks ?? []).map((block) => ({
			id: `m:${block.index}`,
			// The piece and, ONLY when it is not an exact match, its share. `2 / 2 nodes`
			// was a count nobody could use.
			text: block.percent === null ? block.form : `${block.form} · ${block.percent}%`,
		})),
		// A ONE-SIDED piece has no counterpart, so it has no MATCH row: it exists on one side
		// only, and its green stub lane is its whole statement.
		...(pair?.analysis?.ast?.unmatched ?? []).filter((block) => block.oneSided !== true).map((block) => ({ id: `m:${block.index}`, text: block.form })),
	];

const astColumnsOf = (list, pair, chosen, marksAtFor) => {
	// Each rendered column gets its OWN id and its share of the width — the board is
	// laid out as `2fr 1.2fr 1fr 1.2fr 2fr`: code keeps the largest share, the trees
	// a little more room for long syntax names. A tree column FITS its strip
	// (`rubber`): a name wider than the column ellipsizes with a tooltip instead of
	// spilling across the corridor into the neighbour's text.
	const code = (side, id, mirrored) => ({ ...columnOf(list, side, 2, pair, chosen, false, marksAtFor(id)), id, mirrored, ratio: 2 });
	const tree = (side, id, mirrored) => ({ id, kind: "items", mirrored, ratio: 1.2, cap: true, fit: "rubber", items: astItemsOf(pair, side) });
	// The middle column is the MATCH, not the code: each row is one node name that is
	// shared, with how many times it occurs on each side.
	const match = {
		id: "2",
		kind: "items",
		mirrored: false,
		ratio: 1,
		fit: "rubber",
		// Each match row states the BLOCK it stands for and what that block is worth: a
		// longer piece and a rarer construct are stronger evidence, and the number is the
		// same arithmetic the verdict uses.
		items: astMatchOf(pair).map((entry) => ({ id: entry.id, text: entry.text })),
	};

	// 0 code · 1 tree · 2 match · 3 tree · 4 code
	return [code(0, "0", false), tree(0, "1", false), match, tree(1, "3", true), code(1, "4", true)];
};

/**
 * ONE LANE PER BLOCK — BOTH SIDES IN THE SAME LANE:
 *
 *   the block's rows  ←→  its construct  ←→  the match row  ←→  its construct  ←→  its rows
 *
 * A block index is ONE matched pair, so both sides of it are the same subject: the lane
 * has to name five ends, not one side at a time. Built per side, the pointer on the left
 * `call:toLowerCase` lit three columns and the duplicate on the right stayed dark — a
 * "duplicates" screen where the duplicate cannot be seen.
 *
 * `marks` are the ranges of the construct's OWN head — the root node's token (plus the
 * closing bracket on its row for a multi-row object/array/pattern). NOT its descendants:
 * a descendant has its own lane, so hovering a word lights the narrowest construct that
 * writes it instead of the function around it.
 */
// The kinds whose `columnEnd` is the CLOSING bracket, possibly on another row: their own
// head is two ranges (opening on the start row, closing on the end row). Everything else
// is marked by its own token on its start row.
const BRACED_HEADS = new Set(["object", "array", "var-destr"]);

const headSpans = (root) => {
	const braced = BRACED_HEADS.has(root.khind) && root.endLine !== null && root.endLine !== root.line;

	return braced;
};

const headMarksOf = (root, column) => {
	if (root.from === null || root.to === null || root.line === "") return [];
	const marks = headSpans(root)
		? [
				{ column, line: root.line, from: root.from, to: root.from + 1 },
				{ column, line: String(root.endLine), from: root.to - 1, to: root.to },
			]
		: [{ column, line: root.line, from: root.from, to: root.to }];

	return marks.filter((mark) => mark.to > mark.from);
};

const headLinesOf = (root) => {
	const lines = [root.line];
	if (headSpans(root)) lines.push(String(root.endLine));

	return lines.filter((line) => line !== "");
};

const astConnectionsOf = (pair) => {
	// The pieces that were compared and did not correspond: they get a lane too, in the
	// `differs` tone and with no number — they are in no percentage, but their rows are on
	// the board and silence about them read as a bug.
	const unmatched = new Set((pair?.analysis?.ast?.unmatched ?? []).map((block) => block.index));
	// Per side: which block a construct belongs to. The lane marks the construct's OWN
	// head, never its descendants — a descendant has its own lane.
	const sides = [0, 1].map((side) => {
		const byBlock = new Map();
		eachNode(astRootOf(pair, side), (node) => {
			if (node.ownBlock < 0) return;
			byBlock.set(node.ownBlock, node);
		});

		return { codeColumn: side === 0 ? "0" : "4", treeColumn: side === 0 ? "1" : "3", byBlock };
	});

	const rows = [];
	const blocks = new Set();
	for (const { byBlock } of sides) for (const block of byBlock.keys()) blocks.add(block);
	for (const block of [...blocks].sort((a, b) => a - b)) {
		const ends = [];
		const marks = [];
		const codeLines = { "0": [], "4": [] };
		let sideCount = 0;
		for (const { codeColumn, treeColumn, byBlock } of sides) {
			const root = byBlock.get(block);
			// An unpaired block exists on one side only: that side's head is the whole lane.
			if (root === undefined) continue;
			sideCount += 1;
			marks.push(...headMarksOf(root, codeColumn));
			const lines = headLinesOf(root);
			if (lines.length > 0) {
				ends.push({ column: codeColumn, items: lines });
				codeLines[codeColumn].push(...lines);
			}
			ends.push({ column: treeColumn, items: [root.id] });
		}
		if (ends.length === 0) continue;
		// ONE SHAPE FOR EVERY LANE — one-sided or not: the block's own head rows per side
		// as a segment. A green stub is the SAME shape with one side empty.
		const segments = [{ left: codeLines["0"], right: codeLines["4"] }];
		if (sideCount === 1) {
			const column = codeLines["0"].length > 0 ? "0" : "4";
			if (codeLines[column].length === 0) continue;
			rows.push({ id: `b:${block}:stub`, tone: "differs", label: null, ends: [{ column, items: codeLines[column] }], marks, segments });
			continue;
		}
		ends.push({ column: "2", items: [`m:${block}`] });
		// ONE BLOCK, ONE DUPLICATE: the range in the left code column and its range in the
		// right one are the same construct, so each carries the other and a hover lights both.
		const left = marks.filter((mark) => mark.column === "0");
		const right = marks.filter((mark) => mark.column === "4");
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
		rows.push({ id: `b:${block}`, tone: unmatched.has(block) ? "differs" : "same", label: null, ends, marks, segments });
	}

	return rows;
};

export const PairDiff = ({ rows, pair, reveal = false, onReveal, corridor = 220, fit = "scroll", mode = "signature" }) => {
	// Flatten the data's nesting back into plain lines; the board decides what to
	// show (a line in a connection → shown; otherwise → hidden by the board).
	const source = pair?.rows ?? rows;
	const list = source.flatMap((row) => (row.rows ? row.rows : [row]));
	const meta = pair?.columns ?? [];
	const ast = mode === "ast";
	// SWITCH on the tab: every group draws its OWN lanes, not the signature ones.
	const laneKey = mode === "structure" ? "structureConnections" : mode === "controlFlow" ? "controlFlowConnections" : "connections";
	const { connections, chosen } = correspondencesOf(pair, laneKey);
	// THE AST TAB HAS ITS OWN LANES, built here from the shared nodes. The marks it paints
	// must come from THAT list: reading the signature lanes painted a range that belonged
	// to another comparison (or nothing at all, which is why a band had no underline).
	const astLinks = ast ? astConnectionsOf(pair) : null;
	// Word marks belong to the SIGNATURE group: those are the names it compares. The
	// AST, structure and control-flow boards paint constructs, not identifiers.
	// NAMES belong to the signature group: it is the group that compares them.
	// Structure and control flow compare DECLARATIONS — `const` vs `let`, `function`
	// vs `=>`, how many calls — never what a variable is called.
	const paintNames = mode === "signature";
	// The payload's own ranges for this tab: the construct each lane is about (`if`,
	// `const`, `try`, `call`…), keyed by column and line so a row paints exactly what
	// the engine decided to point at — the CLI prints the same ranges.
	const laneMarks = new Map();
	for (const conn of astLinks ?? connections) {
		for (const mark of conn.marks ?? []) {
			const markKey = `${mark.column}\u0000${mark.line}`;
			const list = laneMarks.get(markKey) ?? [];
			// `strong` is the DIFFERENCE channel: the SAME hue, outlined — never a second
			// colour over a `same` row.
			list.push({ from: mark.from, to: mark.to, ...(mark.strong === true ? { strong: true } : {}) });
			laneMarks.set(markKey, list);
		}
	}
	const marksAtFor = (column) =>
		mode === "signature"
			? null
			: mode === "controlFlow"
				? (line) => flowRanges.get(`${column}\u0000${String(line)}`) ?? []
				: (line) => laneMarks.get(`${column}\u0000${String(line)}`) ?? [];
	// ── THE NUMBERS ─────────────────────────────────────────────────────────
	//
	// Structure and control flow count in bare numbers, and a number belongs ABOVE
	// the row it counts — over the argument list for a call, over the start of the
	// row for a step. The payload hands them over already positioned (`from` is a
	// character offset inside the row), so the board only has to draw them.
	const notesAtFor = (column) => (mode === "signature" || mode === "ast" ? null : (id) => pair?.notes?.[mode]?.[column]?.[String(id)] ?? []);
	// ── THE ORDER, IN THE MIDDLE ────────────────────────────────────────────
	//
	// Control flow compares ONE sequence: the same steps in the same order on both sides,
	// so the number belongs in the MIDDLE of the board, written once.
	const numbers = mode === "controlFlow" && !ast ? pair?.flowNumbers ?? [] : [];
	// THE CONSTRUCT OF EVERY STEP, AS A RANGE IN THE CODE. `flowMarks` only carries the
	// ranges the engine happened to report (two lines in a whole file); the steps know where
	// each `const`, `new`, `if`, `call` and `return` starts — so the constructs that are
	// counted in the middle are underlined in the code, exactly as in the structure tab.
	const flowRanges = new Map();
	// The ranges of ONE STEP, both sides: the lane carries them, so pointing at a construct
	// can light it and its duplicate instead of only warming the lane.
	const flowStepMarks = new Map();
	for (const step of numbers) {
		const made = {};
		for (const [column, at] of [
			["0", step.leftStep],
			["1", step.rightStep],
		]) {
			// A construct that spans several lines starts here: the range covers the rest of
			// this line, so the word a reader points at is still in it.
			if (at == null) continue;
			const from = Number(at.column) - 1;
			const to = at.endLine != null ? Number.MAX_SAFE_INTEGER : Number(at.columnEnd);
			if (!Number.isFinite(from) || Number.isNaN(to) || to <= from) continue;
			made[column] = { column, line: String(at.line), from, to };
		}
		// THE STEP IS A PAIR: `const` here is the `const` over there, so each range carries
		// the other one. Hovering it lights both, not only the side the pointer is on.
		const left = made["0"];
		const right = made["1"];
		if (left !== undefined && right !== undefined) {
			left.twin = { column: right.column, line: right.line, from: right.from, to: right.to };
			right.twin = { column: left.column, line: left.line, from: left.from, to: left.to };
		}
		for (const range of Object.values(made)) {
			const key = `${range.column}\u0000${range.line}`;
			const ranges = flowRanges.get(key) ?? [];
			ranges.push(range);
			flowRanges.set(key, ranges);
		}
		flowStepMarks.set(step.id, Object.values(made));
	}
	// ONE STEP, ONE ROW, ONE RIBBON. `const x = new Y()` is a `var` AND a `new`; packing both
	// numbers into the row of one code line made the reader count two constructs on one line
	// while the code writes them one after another. Every step gets its own row.
	const flowConnections = numbers.map((step) => ({
		id: `flow:${step.id}`,
		tone: "same",
		label: null,
		ends: [{ column: "0", items: [String(step.left)] }, { column: "2", items: [step.id] }, { column: "1", items: [String(step.right)] }],
		// ONE SHAPE: a single-pair segment. The middle-column number is extra context,
		// but the correspondence itself is the same pair every other lane carries.
		segments: [{ left: [String(step.left)], right: [String(step.right)] }],
		marks: flowStepMarks.get(step.id) ?? [],
	}));
	for (const step of numbers) chosen.add(`2\u0000${step.id}`);
	const flowColumn =
		numbers.length === 0
			? null
			: {
					id: "2",
					kind: "items",
					mirrored: false,
					// A FIXED narrow strip: the numbers are a caption, and every pixel it takes is a
					// pixel the code loses. `2fr <160px> 2fr` keeps the code as wide as the board allows.
					width: 160,
					// The middle column has its OWN ids (`s:<line>:<n>`), because a number is not a
					// line: the connections name them, so they must differ from the code ids.
					items: numbers.map((step) => ({
						id: step.id,
						text: "",
						segments: [
							{ text: step.text, ink: pairTheme.chrome.text },
							{ text: ` ${step.kind}`, ink: pairTheme.chrome.dim },
						],
					})),
				};
	const columns = ast
		? astColumnsOf(list, pair, chosen, marksAtFor)
		: flowColumn === null
			? meta.map((_, index) => columnOf(list, index, meta.length, pair, chosen, paintNames, marksAtFor(String(index)), notesAtFor(String(index))))
			: [
					// The non-step rows fold away in all three columns at once: the fold runs are the
					// same, so the pills stand at the same height and the ribbons stay level.
					{ ...columnOf(list, 0, 2, pair, chosen, paintNames, marksAtFor("0"), notesAtFor("0")), ratio: 2 },
					flowColumn,
					{ ...columnOf(list, 1, 2, pair, chosen, paintNames, marksAtFor("1"), notesAtFor("1")), ratio: 2 },
				];
	// Prism stays here — the package only receives coloured tokens per column. The AST
	// board tokenizes only the two code columns: a tree row is a syntax name and a
	// match row is `kind · left / right`, and Prism would colour their digits and
	// slashes until the numbers stopped being readable.
	const plain = new Set(["1", "2", "3"]);
	const tokenize = (text, column) => (ast && plain.has(String(column)) ? [{ text }] : tokensOf(text, langOf(meta[Number(column)]?.path)).map((token) => ({ text: token.text, ink: inkOf(token.type) })));

	// A corridor after EVERY column but the last: N columns → N−1 corridors. The
	// count comes from the data, so 2 or 540 columns both work. The ribbons live in
	// the corridor: with no corridor they are painted behind the columns and vanish.
	const gap = ast ? 70 : mode === "controlFlow" ? Math.min(corridor, 110) : corridor;
	const corridors = columns.map((_, index) => (index < columns.length - 1 ? gap : undefined));

	// The legacy adapter turns the domain's columns/connections/blocks into the
	// board's rows/ribbons; the theme carries the semantic colours.
	// Control flow keeps its middle numbering column; the UNMATCHED steps join it as
	// the same green arcs into an empty line every other group uses — `connections`
	// already carries them for this tab (laneKey is `controlFlowConnections`).
	const flowRibbons = mode === "controlFlow" ? [...flowConnections, ...connections.filter((conn) => conn.tone === "differs")] : connections;
	const adapted = adaptLegacyBoard({ columns, connections: astLinks ?? (mode === "controlFlow" ? flowRibbons : connections), blocks: [] });
	const contractTheme = buildContractTheme();

	return (
		<ThemeProvider theme={contractTheme}>
			<CodeDiff
				columns={adapted.columns}
				ribbons={adapted.ribbons}
				corridors={corridors}
				// The two trees scroll together on BOTH axes; each code column scrolls with
				// its own side; a tree never drags code sideways.
				sync={ast ? [{ columns: ["1", "3"], axis: "xy" }, { columns: ["0", "4"], axis: "xy" }, { columns: ["0", "2", "4"], axis: "y" }] : [{ columns: columns.map((_, index) => String(index)), axis: "xy" }]}
				fit={fit}
				tokenize={tokenize}
				// The owner's chip OWNS reveal: the board shows exactly this state and reports
				// fold-button toggles back through the events map.
				state={{ revealed: reveal }}
				events={onReveal === undefined ? undefined : { "board:revealChange": (p) => onReveal(p.revealed) }}
				config={{ boardHeight: "68vh", fullMount: 120 }}
			/>
		</ThemeProvider>
	);
};

export default PairDiff;
