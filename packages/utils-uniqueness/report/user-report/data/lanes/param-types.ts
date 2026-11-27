"use strict";

// ── POSITIONAL PARAMETER TYPES, ON THE BOARD ─────────────────────────────
//
// The matcher scores INFERRED types (the checker resolved them from a contextual
// position) as facts, so they must be drawn too. When a type has no WRITTEN
// range, the fact is anchored to the nearest written anchor the parser always
// has: the parameter NAME, or the declaration HEAD row.
//
// Whether two types matched is the MATCHER'S answer (`typeSame` / `same`), never
// a second text comparison: a deep-equal inferred `boolean` counted in the
// numerator must draw as a lane, not as a mismatch.

import { segmentPairs } from "@md-code/sections/code-diff/model";
import { segmentsToEnds, stubConnection } from "./lane-data.js";

export const buildParamTypeLanes = (
	analysis: any,
	leftCandidate: any,
	rightCandidate: any,
	lineTexts: any,
): { connections: any[] } => {
	const connections = [];

	// WHERE a parameter's TYPE is written. Measured from the position the parser
	// reported for the parameter (its line and column) and the type text itself —
	// no word is searched for. `null` when the type is INFERRED.
	const writtenTypeRangeOfParam = (param, column) => {
		if (!param || param.line == null || param.column == null) return null;
		if (param.name == null || param.name === "?" || !param.type) return null;
		const text = lineTexts[Number(column)]?.get(String(param.line)) ?? "";
		const start = Number(param.column) - 1;
		if (start < 0 || start >= text.length) return null;
		const name = String(param.name);
		let at = start;
		if (text.slice(start, start + name.length) === name) at = start + name.length;
		const colon = text.indexOf(":", at);
		if (colon < 0) return null;
		let from = colon + 1;
		while (/\s/.test(text[from] ?? "")) from += 1;
		let to = from + String(param.type).length;
		if (to > text.length) to = text.length;
		if (to <= from) return null;

		return { column: String(column), line: String(param.line), from, to };
	};
	// The parameter NAME — the nearest anchor the parser always has. An inferred
	// type has no written range, so the fact is drawn at the name it belongs to.
	const nameRangeOfParam = (param, column) => {
		if (!param || param.line == null || param.column == null) return null;
		const text = lineTexts[Number(column)]?.get(String(param.line)) ?? "";
		const start = Number(param.column) - 1;
		if (start < 0 || start >= text.length) return null;
		const name = String(param.name ?? "");
		const length = name === "" || name === "?" ? 1 : Math.min(name.length, text.length - start);

		return { column: String(column), line: String(param.line), from: start, to: start + length };
	};
	// A parameter's fact anchor: the written type range when there is one, else
	// its name. A scored fact is never invisible just because the type was inferred.
	const paramAnchor = (param, column) => writtenTypeRangeOfParam(param, column) ?? nameRangeOfParam(param, column);
	const typeInferred = (param, column) => {
		if (!param) return false;
		const type = String(param.type ?? "").trim();
		if (!type || type === "?") return false;

		return writtenTypeRangeOfParam(param, column) === null;
	};
	// The caption says WHAT the rows are — category only. The two types a reader can
	// already see in the code were printed as `boolean ≡ boolean`; that is a type dump
	// the code shows, so it is gone. `(inferred)` stays: that fact is NOT in the code.
	const paramTypeLabel = (inferred) => (inferred ? "parameter type (inferred)" : "parameter type");

	const leftRawParams = leftCandidate?.params ?? [];
	const rightRawParams = rightCandidate?.params ?? [];
	const paramWidth = Math.max(leftRawParams.length, rightRawParams.length);
	const paramFacts = analysis?.signature?.params ?? [];
	for (let at = 0; at < paramWidth; at += 1) {
		const leftParam = leftRawParams[at] ?? null;
		const rightParam = rightRawParams[at] ?? null;
		const fact = paramFacts[at] ?? null;
		const leftAnchor = paramAnchor(leftParam, 0);
		const rightAnchor = paramAnchor(rightParam, 1);
		const inferred = typeInferred(leftParam, 0) || typeInferred(rightParam, 1);
		// The score's own deep answer (`typeSame`), never a second text comparison.
		if (leftParam && rightParam && fact?.typeSame) {
			const label = paramTypeLabel(inferred);
			if (leftAnchor && rightAnchor) {
				const segments = segmentPairs([{ left: leftParam.line, right: rightParam.line }]);
				connections.push({
					connectionId: `same:param-type:${at + 1}`,
					label,
					tone: "same",
					segments,
					ends: segmentsToEnds(segments),
					marks: [
						{
							...leftAnchor,
							twin: { column: "1", line: rightAnchor.line, from: rightAnchor.from, to: rightAnchor.to },
						},
						{ ...rightAnchor, twin: { column: "0", line: leftAnchor.line, from: leftAnchor.from, to: leftAnchor.to } },
					],
				});
			} else if (leftAnchor && leftParam.line != null)
				connections.push(stubConnection(`same:param-type:${at + 1}:stub:0`, label, "0", leftParam.line));
			else if (rightAnchor && rightParam.line != null)
				connections.push(stubConnection(`same:param-type:${at + 1}:stub:1`, label, "1", rightParam.line));
		} else {
			// UNMATCHED, or a position only ONE side declares: a green stub on each
			// side that carries the fact. The fact was scored, so it is drawn.
			const label = paramTypeLabel(inferred);
			if (leftParam && leftParam.line != null)
				connections.push(stubConnection(`same:param-type:${at + 1}:stub:0`, label, "0", leftParam.line));
			if (rightParam && rightParam.line != null)
				connections.push(stubConnection(`same:param-type:${at + 1}:stub:1`, label, "1", rightParam.line));
		}
	}

	return { connections };
};
