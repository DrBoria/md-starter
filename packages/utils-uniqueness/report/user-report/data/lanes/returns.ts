"use strict";

// ── THE RETURN ITSELF ─────────────────────────────────────────────────────
//
// A name says which keys an object has; it says nothing about handing that
// object back. The two `return` lines are the same value and belong together,
// so they are a connection like any other.

import { segmentPairs } from "@md-code/sections/code-diff/model";
import { segmentsToEnds, stubConnection } from "./lane-data.js";
import { percentOf } from "@md-code/utils-uniqueness/evidence.js";
import { wordOf } from "@md-code/utils-uniqueness/report/user-report/data/word.js";
import * as diff from "@md-code/utils-uniqueness/report/user-report/data/diff.js";

export const buildReturnLanes = (analysis: any, lineTexts: any, hidden: any): { connections: any[] } => {
	const connections = [];
	const returns = analysis?.signature?.returnValues;
	if (returns && ((returns.left?.length ?? 0) > 0 || (returns.right?.length ?? 0) > 0)) {
		const same = returns.pairs.filter((pair) => pair.same);

		// THE EXPRESSIONS COMPARED, AS MARKS OF THE LANE. A word-level diff of the
		// two returned expressions, addressed by the columns the parser reported.
		// Changed runs are the SAME hue held stronger (`strong` outline), never the
		// green DIFF hue over a red row: colour is not the only channel.
		const expressionMarks = [];
		const addRun = (column, line, from, to, _changed) => {
			if (to <= from) return;
			// `strong` is the board's HOVER-ONLY channel (it adds it itself on focus):
			// baking it into the static data painted every changed range permanently.
			// The MARKS stay — they feed hover and the twin chain; only the flag goes.
			expressionMarks.push({ column, line: String(line), from, to });
		};
		const addSide = (column, value, runs) => {
			const headLine = Number(value.expressionLine ?? value.line);
			const endLine = Number(value.endLine ?? value.line);
			// A MULTI-LINE expression (a `.then` chain, an object literal written over
			// several rows) is marked on its HEAD LINE only: the lines below belong to the
			// constructs written there, not to the `return` lane. Hovering a word inside a
			// callback must light that construct, never the return.
			const multi = endLine > headLine || String(value.text ?? "").includes("\n");
			const headText = lineTexts[Number(column)]?.get(String(headLine)) ?? "";
			let line = headLine;
			let at = (value.column ?? 1) - 1;
			for (const run of runs ?? []) {
				const parts = String(run.text ?? "").split("\n");
				parts.forEach((part, index) => {
					if (index > 0) {
						line += 1;
						at = 0;
					}
					if (part.length === 0) return;
					if (multi) {
						if (line !== headLine) {
							at += part.length;

							return;
						}
						// `expressionLine, column-1 .. end of that line` — the head of the
						// expression, clipped to the row it starts on.
						addRun(column, line, at, Math.min(at + part.length, headText.length), run.changed === true);
					} else {
						addRun(column, line, at, at + part.length, run.changed === true);
					}
					at += part.length;
				});
			}
		};
		for (const entry of same) {
			const left = entry?.left;
			const right = entry?.right;
			if (typeof left?.text !== "string" || typeof right?.text !== "string") continue;
			if (left.text === "" || right.text === "") continue;
			const words = diff.diffWords(left.text, right.text);
			addSide("0", left, words.left);
			addSide("1", right, words.right);
		}

		// A lane EXISTS only for a value both sides hand back. Two different returns are
		// evidence of the opposite, and drawing a ribbon at 0% claimed a correspondence
		// that is not there.
		if (same.length > 0) {
			// ONE connection, its matched rows grouped into MAXIMAL CONTIGUOUS
			// SEGMENTS per side. `segments` is the shape EVERY lane uses: a ribbon
			// per segment, so an unmatched run between two returns is never painted.
			// Gluing honours the text law: two returns on adjacent rows glue only when
			// the rows share one text; a differing return is its own segment.
			const segments = segmentPairs(
				same.map((pair) => ({ left: pair.left, right: pair.right })),
				hidden,
				lineTexts,
			);
			const ends = segmentsToEnds(segments);
			if (segments.length > 0 && ends.every((end) => end.items.length > 0)) {
				// The lane's number is the CORRESPONDENCE of the returns — the same shape is
				// 100% and prints nothing, a partial one prints its share. An evidence
				// coefficient here read as "36% similar" over identical returns.
				const share = same.length / returns.pairs.length;
				const text = wordOf("returns", same.length);
				connections.push({
					connectionId: "same:return",
					label: share >= 1 ? text : `${text} · ${percentOf(share)}%`,
					tone: "same",
					ends,
					segments,
					marks: expressionMarks,
				});
			}
		}

		// RETURNS WITH NO COUNTERPART are one-sided members: a green stub at the row
		// they are written on. A PAIRED return that DEEP-DIFFERS is a scored
		// denominator fact too — it gets a stub on each side (the red lane is only
		// for values that actually correspond). The lane's denominator has to be
		// visible.
		const pairs = returns.pairs ?? [];
		const usedLeft = new Set(pairs.map((pair) => Number(pair.left?.line)));
		const usedRight = new Set(pairs.map((pair) => Number(pair.right?.line)));
		for (const pair of pairs) {
			if (pair.same) continue;
			if (pair.left?.line != null)
				connections.push(
					stubConnection(`same:return:stub:0:${pair.left.line}`, wordOf("returns", 1), "0", pair.left.line),
				);
			if (pair.right?.line != null)
				connections.push(
					stubConnection(`same:return:stub:1:${pair.right.line}`, wordOf("returns", 1), "1", pair.right.line),
				);
		}
		for (const value of returns.left ?? []) {
			if (value?.line == null || usedLeft.has(Number(value.line))) continue;
			connections.push(stubConnection(`same:return:stub:0:${value.line}`, wordOf("returns", 1), "0", value.line));
		}
		for (const value of returns.right ?? []) {
			if (value?.line == null || usedRight.has(Number(value.line))) continue;
			connections.push(stubConnection(`same:return:stub:1:${value.line}`, wordOf("returns", 1), "1", value.line));
		}
	}

	return { connections };
};
