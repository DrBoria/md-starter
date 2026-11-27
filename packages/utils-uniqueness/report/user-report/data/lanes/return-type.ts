"use strict";

// ── THE DECLARED RETURN TYPE AND THE RETURN ROLE, ON THE BOARD ────────────
//
// The declared return type is a scored fact, drawn where the type is written.
// When it is INFERRED (an arrow with no annotation) the fact is anchored to the
// declaration HEAD row — the `=>` of an arrow, or the function name. The RETURN
// ROLE is its OWN scored fact (`returnRoleMatch`), so it gets its OWN ribbon,
// anchored on the RETURN EXPRESSION range (falling back to the return-type
// anchor when a side has no return expression).

import { segmentPairs } from "@md-code/sections/code-diff/model";
import { segmentsToEnds, stubConnection } from "./lane-data.js";
import { pieceWord } from "@md-code/utils-uniqueness/evidence.js";

const textOfCell = (cell) =>
	cell == null ? "" : cell.words ? cell.words.map((word) => word.text).join("") : (cell.text ?? "");

export const buildReturnTypeLanes = (
	analysis: any,
	leftCandidate: any,
	rightCandidate: any,
	lineTexts: any,
	annotated: any,
	declaration: any,
): { connections: any[] } => {
	const connections = [];

	// The DECLARED RETURN TYPE. When it is WRITTEN, its range is the text after
	// the closing `)` of the head row. When it is INFERRED (an arrow with no
	// annotation), the matcher still scored it — so anchor it to the head row
	// itself: the `=>` of an arrow, or the function name.
	const writtenReturnRange = (candidate, column) => {
		const rawType = String(candidate?.returnType ?? "").trim();
		if (!rawType || rawType === "?") return null;
		const row = annotated.rows[declaration.end];
		const cell = row?.cells?.[column] ?? (column === 0 ? row?.left : row?.right);
		if (!cell) return null;
		const text = textOfCell(cell);
		const close = text.lastIndexOf(")");
		const at = text.indexOf(rawType, close >= 0 ? close : 0);
		if (at < 0) return null;

		return { column: String(column), line: String(cell.no), from: at, to: at + rawType.length };
	};
	// The declaration HEAD row — the one anchor an inferred return type has.
	const headRangeOf = (column) => {
		const row = annotated.rows[declaration.end];
		const cell = row?.cells?.[column] ?? (column === 0 ? row?.left : row?.right);
		if (!cell) return null;
		const text = textOfCell(cell);
		const arrow = text.indexOf("=>");
		if (arrow >= 0) return { column: String(column), line: String(cell.no), from: arrow, to: arrow + 2 };
		const named = /\bfunction\b\s*\*?\s*([A-Za-z_$][\w$]*)/.exec(text);
		if (named) {
			const at = text.indexOf(named[1], named.index);

			return { column: String(column), line: String(cell.no), from: at, to: at + named[1].length };
		}
		const from = text.search(/\S/);
		if (from < 0) return null;

		return { column: String(column), line: String(cell.no), from, to: from + 1 };
	};
	const returnFact = analysis?.signature?.returnType ?? null;
	const writtenLeftReturn = writtenReturnRange(leftCandidate, 0);
	const writtenRightReturn = writtenReturnRange(rightCandidate, 1);
	const leftReturn = writtenLeftReturn ?? headRangeOf(0);
	const rightReturn = writtenRightReturn ?? headRangeOf(1);
	// The RETURN ROLE is its OWN scored fact (`returnRoleMatch`), so it gets its
	// OWN ribbon — never appended to the return-type caption. Its degree is the
	// generic piece rule: same role = 1 (bare word), a differing role = the
	// partial tier (50%). It anchors on the RETURN EXPRESSION range (the value
	// the body hands back), falling back to the return-type anchor when a side
	// has no return expression.
	const leftRole = analysis?.signature?.left?.returns?.role ?? null;
	const rightRole = analysis?.signature?.right?.returns?.role ?? null;
	// The return expression's written range: the first returned value's span.
	const returnExpressionRange = (candidate, column) => {
		const values = candidate?.signature?.returns?.values ?? [];
		const first = values.find((value) => value && value.line != null);
		if (!first) return null;
		const lineNo = Number(first.line);
		const text = lineTexts[Number(column)]?.get(String(lineNo)) ?? "";
		const from = Math.max(0, Number(first.column ?? 1) - 1);
		const end = first.columnEnd != null ? Number(first.columnEnd) : from + String(first.text ?? "").length;
		const to = Math.min(Math.max(end, from + 1), text.length > from ? text.length : end);

		return { column: String(column), line: String(lineNo), from, to };
	};
	// A fact is INFERRED when it exists but has no written range on that side.
	const leftReturnInferred = Boolean(returnFact?.leftPresent) && writtenLeftReturn === null;
	const rightReturnInferred = Boolean(returnFact?.rightPresent) && writtenRightReturn === null;
	const returnInferred = leftReturnInferred || rightReturnInferred;
	// Category + the COMPUTED degree. The two types were dumped as
	// `promise<{…}> ≡ promise<{…}>` — the code already shows them; the percent
	// says how far the two written types agree (exact = bare word).
	const returnTypeWord = returnInferred ? "return type (inferred)" : "return type";
	const returnTypeLabel = (degree) => pieceWord(returnTypeWord, degree, 1);
	const leftReturnPresent = Boolean(returnFact?.leftPresent);
	const rightReturnPresent = Boolean(returnFact?.rightPresent);
	if (leftReturnPresent && rightReturnPresent) {
		const degree = typeof returnFact?.degree === "number" ? returnFact.degree : returnFact?.same ? 1 : 0;
		const label = returnTypeLabel(degree);
		if (leftReturn && rightReturn) {
			const segments = segmentPairs([{ left: leftReturn.line, right: rightReturn.line }]);
			connections.push({
				connectionId: "same:return-type",
				label,
				tone: "same",
				segments,
				ends: segmentsToEnds(segments),
				marks: [
					{ ...leftReturn, twin: { column: "1", line: rightReturn.line, from: rightReturn.from, to: rightReturn.to } },
					{ ...rightReturn, twin: { column: "0", line: leftReturn.line, from: leftReturn.from, to: leftReturn.to } },
				],
			});
		} else if (leftReturn) connections.push(stubConnection("same:return-type:stub:0", label, "0", leftReturn.line));
		else if (rightReturn) connections.push(stubConnection("same:return-type:stub:1", label, "1", rightReturn.line));
	} else {
		// Present on one side only: a green stub on the side that carries the
		// fact. Scored, so drawn.
		const label = returnTypeLabel(1);
		if (leftReturnPresent && leftReturn)
			connections.push(stubConnection("same:return-type:stub:0", label, "0", leftReturn.line));
		if (rightReturnPresent && rightReturn)
			connections.push(stubConnection("same:return-type:stub:1", label, "1", rightReturn.line));
	}

	// The ROLE ribbon, on the return expression range both sides.
	const roleWord = "return role";
	const roleDegree = leftRole === rightRole ? 1 : 0.5;
	const roleLabel = pieceWord(roleWord, roleDegree, 1);
	const leftRoleAnchor = returnExpressionRange(leftCandidate, 0) ?? leftReturn;
	const rightRoleAnchor = returnExpressionRange(rightCandidate, 1) ?? rightReturn;
	if (leftRole != null && rightRole != null) {
		if (leftRoleAnchor && rightRoleAnchor) {
			const segments = segmentPairs([{ left: Number(leftRoleAnchor.line), right: Number(rightRoleAnchor.line) }]);
			if (segments.length > 0) {
				connections.push({
					connectionId: "same:return-role",
					label: roleLabel,
					tone: "same",
					segments,
					ends: segmentsToEnds(segments),
					marks: [
						{
							...leftRoleAnchor,
							twin: { column: "1", line: rightRoleAnchor.line, from: rightRoleAnchor.from, to: rightRoleAnchor.to },
						},
						{
							...rightRoleAnchor,
							twin: { column: "0", line: leftRoleAnchor.line, from: leftRoleAnchor.from, to: leftRoleAnchor.to },
						},
					],
				});
			}
		} else if (leftRoleAnchor)
			connections.push(stubConnection("same:return-role:stub:0", roleWord, "0", leftRoleAnchor.line));
		else if (rightRoleAnchor)
			connections.push(stubConnection("same:return-role:stub:1", roleWord, "1", rightRoleAnchor.line));
	}

	return { connections };
};
