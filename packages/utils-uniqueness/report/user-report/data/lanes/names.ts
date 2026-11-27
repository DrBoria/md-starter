"use strict";

// ── THE FUNCTION NAME ITSELF, WORD BY WORD ────────────────────────────────
//
// One lane per shared name (ONE LANE PER NAME), plus one word lane that pairs
// the name rows by k-th position and underlines only the words both names have.
// The label states WHAT the rows are AND what this category gives the verdict —
// the same arithmetic the matcher uses, so a caption never promises a share the
// score does not count.

import { segmentPairs, pairLinesByText } from "@md-code/sections/code-diff/model";
import { segmentsToEnds, stubConnection } from "./lane-data.js";
import { percentOf } from "@md-code/utils-uniqueness/evidence.js";
import { wordOf } from "@md-code/utils-uniqueness/report/user-report/data/word.js";

export const buildNameLanes = (analysis: any, lineTexts: any, hidden: any): { connections: any[]; rowTones: any[] } => {
	const names = analysis?.signature?.names;
	if (!names) return { connections: [], rowTones: [] };

	// WHICH ROWS BREAK a lane, per column: `differs` on the row, `same` (absent) on
	// the rest of it. The row's own tone, so the board paints it without being told
	// about a second list of ids.
	const connections = [];

	names.byColumn = [names.sites?.left ?? [], names.sites?.right ?? []];
	// Shared words of each function name, WITH their columns. Always an array;
	// one name can contribute 1 word, or several.
	names.byColumnWords = [names.wordSites?.left ?? [], names.wordSites?.right ?? []];

	const rowTones: any[] = names.byColumn.map(() => ({}));

	// connectionId → column → ids of the places that declare a shared name.
	// EVERY place the name is written is an id, not just the first one: a name used
	// twice (`type:` in two entries of the same array) is the same name twice, and
	// dropping the second occurrence hid a whole matched block.
	//
	// The label states WHAT the rows are AND what this category gives the verdict — the
	// same arithmetic the matcher uses, so a caption never promises a share the score
	// does not count. A site without a label (a key read from the tree) must not turn
	// `property assignments` into `prop`.
	const siteBag = (column, kind) => {
		const bag = new Map();
		for (const site of names.byColumn[column] ?? []) {
			if (site.kind !== kind || site.line == null) continue;
			bag.set(site.name, (bag.get(site.name) ?? 0) + 1);
		}

		return bag;
	};
	// A name is still paired with its twin — `actionName` never joins `cb` — but
	// `historyCapacity` and `changeLogCapacity` are written one under the other, so
	// they are ONE block, not two lanes with the same caption. Two blocks with rows
	// between them (44–45 and 52–54 here) stay two: the gap is the difference.
	const named = [];
	// WHICH NAMES ACTUALLY GOT A LANE. A name both sides declare is not the same thing as
	// a name both sides declare AS THE SAME KIND: `entries` is a property on one side and
	// a parameter on the other, so it has no lane — and painting it was a match the board
	// claimed without drawing it.
	const matchedNames = new Set();
	for (const name of names.common) {
		const perColumn = names.byColumn.map((sites) =>
			(sites ?? []).filter((site) => site.name === name && site.line != null),
		);
		if (perColumn.some((sites) => sites.length === 0)) continue;
		// The category both sides declare the name as — `parameters`, `variable declarations`.
		const kinds = [
			...new Set(
				perColumn[0]
					.map((site) => site.kind)
					.filter((kind) => perColumn.every((sites) => sites.some((site) => site.kind === kind))),
			),
		];
		for (const kind of kinds) {
			const ends = perColumn.map((sites, column) => ({
				column: String(column),
				items: [...new Set(sites.filter((site) => site.kind === kind).map((site) => String(site.line)))].sort(
					(a, b) => Number(a) - Number(b),
				),
			}));
			if (ends.some((end) => end.items.length === 0)) continue;
			// The label says WHAT the rows are — a site without one (a key read from the
			// tree) must not turn `property assignments` into `prop`. The PERCENT is not
			// computed here: it belongs to the lane it is printed on, never to the category.
			const text = perColumn.flat().find((site) => site.kind === kind && site.label)?.label ?? kind;
			named.push({ connectionId: `same:${kind}:${name}`, kind, text, name, ends });
			matchedNames.add(name);
		}
	}
	// Row order, so "next to" means what the reader sees, not the alphabet.
	named.sort((a, b) => Number(a.ends[0].items[0]) - Number(b.ends[0].items[0]));
	// WHERE a correspondence is BROKEN, per kind and per column: the occurrences one
	// side declares and the other does not (`pixels` in a parameter list). They are part
	// of the SAME lane — a lane's percent is matched/total, so the rows that make up the
	// denominator have to be on the board — and they are painted `differs`.
	const orphansOf = (kind) => {
		const byColumn = new Map();
		for (let column = 0; column < names.byColumn.length; column += 1) {
			const perName = new Map();
			for (const site of names.byColumn[column] ?? []) {
				if (site.kind !== kind || site.line == null) continue;
				const list = perName.get(site.name) ?? [];
				list.push(Number(site.line));
				perName.set(site.name, list);
			}
			byColumn.set(column, perName);
		}
		// The occurrences BEYOND what the other side has: the surplus is the break.
		const lines = new Map();
		for (const [column, perName] of byColumn) {
			const broken = new Map();
			for (const [name, where] of perName) {
				const twin = byColumn.get(names.byColumn.length - 1 - column)?.get(name) ?? [];
				if (where.length <= twin.length) continue;
				for (const line of [...where].sort((a, b) => a - b).slice(twin.length)) broken.set(line, name);
			}
			lines.set(column, broken);
		}

		return lines;
	};
	// W2R — ONE LANE PER NAME. `const sign`, `const abs`, `const rounded` are THREE
	// names, so they are THREE lanes, each with its own connectionId / label /
	// ribbon(s) — never one "variable declarations" lane fusing them. The gluing
	// LAW (identical TEXT only, never category adjacency) is the OWNER's.
	const glued: any[] = named.map((lane) => ({
		connectionId: lane.connectionId,
		kind: lane.kind,
		text: lane.text,
		names: new Set([lane.name]),
		ends: lane.ends.map((end) => ({ column: end.column, items: [...end.items] })),
	}));
	// THE BREAKS JOIN THE LANE THEY BELONG TO — the rows between its matches, painted
	// `differs`, so the lane's percent can be checked on the board and not only trusted.
	for (const lane of glued) {
		if (lane.kind === undefined) continue;
		const orphans = orphansOf(lane.kind);
		// The rows this lane MATCHED, before its break rows are appended: the
		// correspondence is the k-th paired with the k-th, cut into segments.
		const matchedLines = lane.ends.map((end) => [...end.items]);
		lane.stubLines = [];
		lane.ends = lane.ends.map((end) => {
			const column = Number(end.column);
			const numbers = end.items.map(Number).filter((number) => Number.isFinite(number));
			if (numbers.length === 0) return end;
			const from = Math.min(...numbers);
			const to = Math.max(...numbers);
			const extra = [];
			for (const [line, name] of orphans.get(column) ?? []) {
				if (line < from || line > to) continue;
				extra.push(String(line));
				lane.stubLines.push({ column: end.column, line: String(line) });
				lane.names.add(name);
			}
			// A partial lane is STILL a duplicate (red) at its percent — the break
			// rows join the lane's ends but carry no tone of their own, so the
			// ribbon keeps its `same` colour and the caption carries the %.
			// Green is reserved for a member that exists on ONE side only.

			return {
				column: end.column,
				items: [...new Set([...end.items, ...extra])].sort((a, b) => Number(a) - Number(b)),
			};
		});
		// THE MATCHED CORRESPONDENCE AS SEGMENTS. The lane keeps ONE label; the
		// ribbons are one per contiguous SAME-TEXT run, so a gap between two matched
		// rows — or a neighbour of a DIFFERENT text — is never painted as matched.
		// LEFT pairs with RIGHT by TEXT identity, never by the k-th position: two
		// variable declarations written on different rows are paired by their text.
		const matchedPairs = pairLinesByText(matchedLines[0], matchedLines[1], lineTexts);
		lane.segments = segmentPairs(matchedPairs, hidden, lineTexts);
		// THE LANE'S OWN NUMBER: the share of what this lane shows. A lane of one name that
		// matched is 100% and prints nothing — the category's share is not its business.
		const leftBag = siteBag(0, lane.kind);
		const rightBag = siteBag(1, lane.kind);
		let matched = 0;
		let total = 0;
		for (const name of lane.names) {
			matched += Math.min(leftBag.get(name) ?? 0, rightBag.get(name) ?? 0);
			total += Math.max(leftBag.get(name) ?? 0, rightBag.get(name) ?? 0);
		}
		const share = total === 0 ? 1 : matched / total;
		// The caption names the piece in the NUMBER it has: one row is one `parameter`,
		// one shared name is one `function name`.
		const text = wordOf(lane.text, lane.names.size);
		lane.label = share >= 1 ? text : `${text} · ${percentOf(share)}%`;
		// A name only ONE side declares is a green stub at its own row.
		for (const stub of lane.stubLines)
			connections.push(
				stubConnection(`${lane.connectionId}:stub:${stub.column}:${stub.line}`, lane.label, stub.column, stub.line),
			);
	}
	glued.sort((a, b) => Number(a.ends[0].items[0]) - Number(b.ends[0].items[0]));
	connections.push(...glued);
	// The view paints a name because the DATA says it has a lane, never because it happens
	// to sit on a row some other lane selected.
	names.matched = [...matchedNames];

	// THE FUNCTION NAME ITSELF, word by word. `createPlainAdapter` and
	// `createDifficultAdapter` share `create` and `Adapter` — that is a partial
	// match, so the two rows are ONE lane and only the words both names have are
	// painted (the view paints `wordSites` by column, never by searching the text).
	const wordLines = (sites) =>
		[...new Set((sites ?? []).filter((word) => word.line != null).map((word) => String(word.line)))].sort(
			(a, b) => Number(a) - Number(b),
		);
	const leftWords = wordLines(names.wordSites?.left);
	const rightWords = wordLines(names.wordSites?.right);
	// THE SHARED WORD RANGE, per side, as ONE CONTINUOUS range per row: from the
	// first shared word's start to the last shared word's end. Two shared words
	// with an unshared word between them (`create|Plain|Adapter`) are ONE range, so
	// the ribbon runs continuously through the matched words — it never breaks.
	const wordRangesOf = (sites) => {
		const byLine = new Map();
		for (const word of sites ?? []) {
			if (word.line == null) continue;
			const line = Number(word.line);
			const from = word.column - 1;
			const to = from + String(word.name).length;
			const current = byLine.get(line);
			byLine.set(line, current ? { from: Math.min(current.from, from), to: Math.max(current.to, to) } : { from, to });
		}

		return byLine;
	};
	const wordMarks = (sites, column) =>
		[...wordRangesOf(sites)].map(([line, range]) => ({
			column: String(column),
			line: String(line),
			from: range.from,
			to: range.to,
		}));
	if (names.words?.common?.length > 0 && leftWords.length > 0 && rightWords.length > 0) {
		const words = Math.max(names.words.left.length, names.words.right.length);
		const share = words === 0 ? 0 : names.words.common.length / words;
		// The NAME rows correspond by NAME identity (a function name is ONE row), not
		// by full-row text: `fetchUserById` and `loadUser` are DIFFERENT text but the
		// SAME word `user`. So this lane pairs its name rows by k-th position (one row
		// each side) — that IS word-identity — and the shared-word RANGES below carry
		// the exact columns. The continuity lives in the range, never in a line zip.
		const count = Math.min(leftWords.length, rightWords.length);
		const pairs = Array.from({ length: count }, (_, index) => ({ left: leftWords[index], right: rightWords[index] }));
		const segments = segmentPairs(pairs, hidden);
		connections.push({
			connectionId: "same:name-word",
			// The names correspond word for word — no number. A partial one prints its
			// intersection, never `2/3`. It is ONE name on each side, so the caption says
			// `function name`.
			label: (() => {
				const text = wordOf("function names", 1);

				return share >= 1 ? text : `${text} · ${percentOf(share)}%`;
			})(),
			tone: "same",
			segments,
			ends: segmentsToEnds(segments),
			// The exact shared-word ranges, emitted HERE from the data's own word sites so
			// the board underlines them instead of reconstructing ranges from marks.
			marks: [...wordMarks(names.wordSites?.left, 0), ...wordMarks(names.wordSites?.right, 1)],
		});
	}

	return { connections, rowTones };
};
