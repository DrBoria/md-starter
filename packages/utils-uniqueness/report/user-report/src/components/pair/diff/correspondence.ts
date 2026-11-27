"use strict";

import { nameRangesOf } from "./names";
import { segmentMarksOf } from "@md-code/utils-uniqueness/report/user-report/data/lane-marks.js";

// ONE source of truth for the signature tab: the CORRESPONDENCES of shared names.
// The same picks drive BOTH the ribbons (connections) and the painted marks, so a
// highlighted word is always on a ribbon and a ribbon always joins highlighted
// words. Columns come from the DATA (`pair.columns`, `row.cells`, `byColumn`) and
// are addressed by index — no left/right. Other tabs group rows by their verdict.
// Nothing here words a match: every connection arrives with its label.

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

export { correspondencesOf };
