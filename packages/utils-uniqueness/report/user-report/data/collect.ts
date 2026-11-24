"use strict";

// Assemble the ONE JSON payload the overview renders. Everything the browser
// needs is computed here: the findings, their numbers, the real source of both
// sides, the line/word diff and the nested callee diffs. The React bundle stays
// dumb, and the HTML file is self-contained — openable from disk, no server, no
// network, no sidecar files.

import * as path from "node:path";
import * as pkg from "../../../package.json";
import { DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS } from "../../../decision-maker";

import { describeComp } from "../../errorTypes";
import { findingText } from "../../cli-report";
import { SIGNALS, kindOf } from "../../errorTypes/vocabulary/labels";
import { buildGroups } from "./groups";
import { buildFolders } from "./folders";
import { buildIndex, entryOf, expansionsFor } from "./calls";
import * as source from "./source";
import * as diff from "./diff";
import { annotate } from "./annotate";
import { analyze } from "../../matchers";
import { percentOf } from "../../../evidence";
import { alignSteps, weightsOf } from "../../../matcher/control-flow";
import { sitesByKind } from "../../../normalize/tree";
import { candidateIndex, lookupCandidate } from "../../../normalize/candidate";
import { countLabel } from "../../matchers/structure/count";
import { wordOf } from "./word";
import { FLOW_KINDS, flowRarity, flowWord } from "../../../constants";
import { declarationOf } from "../../matchers/signature/declaration";
import { KIND, ROW, MAX_EXPANSIONS_PER_PAIR, EXPANSION_MIN_CONFIDENCE, STRUCTURAL_KINDS } from "../../../constants";

// A filtered-out pair is informational: the decision panel explains why, and a
// side-by-side of rows a filter has already dismissed would only inflate the
// page.
const DIFFABLE = new Set([KIND.Duplicate, KIND.Similar, KIND.Part]);

const abs = (repoRoot, relPath) => (path.isAbsolute(relPath) ? relPath : path.resolve(repoRoot, relPath));

const spanForPlace = (repoRoot, item) => {
	if (!item || !item.path) return null;
	const lines = source.spanOf(abs(repoRoot, item.path), item.line, item.endLine ?? item.line);

	return { ...item, startLine: lines.startLine, endLine: lines.endLine, lines: lines.lines, missing: lines.missing };
};

const annotateRows = (list) => annotate(list);

// ── SEGMENTS ───────────────────────────────────────────────────────────────
//
// EVERY lane — returns, structure kinds, control-flow steps, AST blocks, names,
// type evidence — carries its correspondence as SEGMENTS, never as a flat
// min..max span. Two paired rows belong to the same segment only when BOTH sides
// step forward by at most one line (`0` — the same line, `1` — the very next
// row). A gap on either side is a DIVERGENCE: the correspondence branches there,
// so a new segment starts. The board draws one ribbon per segment, which means a
// line BETWEEN two matched rows is never painted as if it had matched.
//
// The function is deliberately BLIND: it knows nothing about returns, calls or
// functions. Its input is any array of pairs naming a line on each side and its
// output is always `[{ left:[lines], right:[lines] }]` with line NUMBERS as
// strings — the address a ribbon end uses.
const lineNumberOf = (side) => {
	const raw = side !== null && typeof side === "object" ? side.line : side;
	const value = Number(raw);

	return Number.isFinite(value) ? value : null;
};

const uniqueSortedLines = (lines) => [...new Set(lines.filter((line) => line !== null && line !== undefined))].sort((a, b) => Number(a) - Number(b)).map(String);

// `pairs`: `[{ left:<line|{line}>, right:<line|{line}> }]`.
//
// `hidden` — per side, the set of source lines that are NOT shown on the board (the
// rows folded behind a `fold` row). Adjacency is measured on the rows the READER SEES,
// so a gap made only of hidden rows is a step of 1, not a divergence: the two matched
// rows are next to each other on screen. A gap that contains a shown row still splits.
const stepOfLine = (previous, line, hidden) => {
	if (previous === null) return null;
	const delta = line - previous;
	if (delta < 0) return delta;
	if (delta <= 1) return delta;
	for (let at = previous + 1; at < line; at += 1) if (!hidden?.has(at)) return delta;

	return 1;
};

// NORMALIZED row text — the ONE thing two rows are allowed to correspond on.
// Trim + collapse every whitespace run so `let  x = 1;` and `let x = 1;` are the
// same fact, while `let total = 0;` and `for (const x of xs) {` are not.
const normRowText = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

// The board's row-text knowledge, per column: column index → line → normalized
// text. THE data the pairing/gluing law reads; the board never searches a row.
type RowTexts = readonly Map<string, string>[];

// The text a PAIR is about, or null when the two rows are NOT the same text (a
// pair chosen by identity/type may still have different row text — it stays its
// own single-row segment, never glued to a neighbour of another text).
const pairText = (left: number | null, right: number | null, texts: RowTexts | undefined): string | null => {
	if (texts === undefined) return null;
	const lt = normRowText(texts[0]?.get(String(left)) ?? "");
	const rt = normRowText(texts[1]?.get(String(right)) ?? "");
	return lt !== "" && lt === rt ? lt : null;
};

// ── THE ONE PAIRING RULE (gluing) ──────────────────────────────────────────
//
// Two rows correspond IF AND ONLY IF their TEXT is the same (whitespace-
// normalized). Adjacent corresponding rows glue into one segment; different-text
// rows NEVER glue — not even when both happen to be adjacent on screen. When
// `texts` is supplied the segment can therefore only contain rows that share ONE
// text; a pair whose row texts differ forms its own single-row segment.
const segmentPairs = (pairs, hidden: { left?: Set<number>; right?: Set<number> } = {}, texts?: RowTexts) => {
	const ordered = (pairs ?? [])
		.map((pair) => ({ left: lineNumberOf(pair?.left), right: lineNumberOf(pair?.right), text: pairText(lineNumberOf(pair?.left), lineNumberOf(pair?.right), texts) }))
		.filter((pair) => pair.left !== null && pair.right !== null)
		.sort((a, b) => a.left - b.left || a.right - b.right);
	const segments = [];
	let current = null;
	let currentText = null;
	let lastLeft = null;
	let lastRight = null;
	for (const pair of ordered) {
		const leftStep = stepOfLine(lastLeft, pair.left, hidden.left);
		const rightStep = stepOfLine(lastRight, pair.right, hidden.right);
		// Adjacent means a forward step of 0 or 1 on BOTH sides — counting the folded rows
		// as no step. A negative step (the right side going backwards) is not adjacency.
		const adjacent = current !== null && leftStep !== null && leftStep >= 0 && leftStep <= 1 && rightStep !== null && rightStep >= 0 && rightStep <= 1;
		// THE TEXT GATE: only provided when the caller knows the row texts. Two
		// neighbouring pairs glue only when they are the SAME text — a run of
		// different-text rows is a series of one-row segments, never one rope.
		const sameText = texts === undefined || (pair.text !== null && pair.text === currentText);
		if (adjacent && sameText) {
			current.left.push(pair.left);
			current.right.push(pair.right);
		} else {
			current = { left: [pair.left], right: [pair.right] };
			currentText = pair.text;
			segments.push(current);
		}
		lastLeft = pair.left;
		lastRight = pair.right;
	}

	return segments.map((segment) => ({ left: uniqueSortedLines(segment.left), right: uniqueSortedLines(segment.right) }));
};

// The flat union every legacy reader still wants. Derived FROM the segments, so
// the two can never disagree about which rows a lane covers.
const segmentsToEnds = (segments) => [
	{ column: "0", items: uniqueSortedLines(segments.flatMap((segment) => segment.left)) },
	{ column: "1", items: uniqueSortedLines(segments.flatMap((segment) => segment.right)) },
];

// Pair two LINE LISTS by TEXT IDENTITY: the k-th occurrence of a given text on
// the left pairs with the k-th on the right. A row with no same-text twin on the
// other side is NOT paired — position is never a pairing rule (the k-th left row
// does NOT pair with the k-th right row when their text differs). Returns pairs
// ready for `segmentPairs`, which glues adjacent SAME-TEXT pairs only.
const pairLinesByText = (leftLines, rightLines, texts: RowTexts) => {
	const group = (lines, column) => {
		const byText = new Map();
		for (const line of [...(lines ?? [])].map(Number).filter((value) => Number.isFinite(value)).sort((a, b) => a - b)) {
			const text = normRowText(texts[column]?.get(String(line)) ?? "");
			if (text === "") continue;
			const list = byText.get(text) ?? [];
			list.push(line);
			byText.set(text, list);
		}

		return byText;
	};
	const leftGroups = group(leftLines, 0);
	const rightGroups = group(rightLines, 1);
	const pairs = [];
	for (const [text, lefts] of leftGroups) {
		const rights = rightGroups.get(text);
		if (!rights) continue;
		const count = Math.min(lefts.length, rights.length);
		for (let at = 0; at < count; at += 1) pairs.push({ left: lefts[at], right: rights[at] });
	}

	return pairs;
};

// A one-sided member is a green STUB: one end, the other empty. The board draws
// it as a short ribbon ending mid-corridor (the legend's promise).
const stubConnection = (connectionId, label, column, line) => {
	const segments = [column === "0" ? { left: [String(line)], right: [] } : { left: [], right: [String(line)] }];

	return { connectionId, label, tone: "diff", segments, ends: segmentsToEnds(segments) };
};

// One pair = one diff. The two sides are resolved from the finding's places;
// when a side has no line (a canonical named only by path) the function index
// supplies it.
//
// The payload carries the CODE ONCE: the rows hold the text, so a side is only
// `{ name, path, startLine, endLine }`. Keeping a second copy of every line made
// a real run's page 35 MB, most of it the same characters twice.
const side = (span) => ({ name: span.name ?? null, path: span.path, line: span.line ?? span.startLine, startLine: span.startLine, endLine: span.endLine });

// A nested callee diff is evidence, not the finding: four of them already prove
// the sameness continues, and a pair that is barely similar does not deserve
// any.


// The candidate two of the graphics draw: the EXACT one a finding place names.
// `path#name` is not unique (two anonymous arrows on one line share a name), so
// the lookup goes through `lookupCandidate` — column first, line and the
// finding's own return-type evidence only as a fallback.
const candidateOf = (index, place, expectedReturnType = null) => lookupCandidate(index, place, expectedReturnType);

// The return types the matcher recorded for a pair, as printed in the finding's
// signature evidence (`left, right`). Only used to disambiguate a place that was
// recorded WITHOUT a column; the exact key needs no guessing.
const recordedReturnTypes = (finding) => {
	const row = (finding?.decision?.signals ?? []).find((signal) => signal?.key === "signature");
	const chip = (row?.evidence ?? []).find((entry) => entry?.key === "returnTypes");

	return typeof chip?.value === "string" ? chip.value : null;
};
const expectedReturnType = (finding, side) => {
	const recorded = recordedReturnTypes(finding);
	if (recorded == null) return null;
	const parts = recorded.split(", ");

	return parts[side] ?? null;
};

const buildPair = ({ finding, index, repoRoot, candidates }) => {
	const left = spanForPlace(repoRoot, finding.left);
	let rightPlace = finding.right;
	// A canonical named only by path has no line yet: the function index supplies
	// it. The entry is resolved by COLUMN first, so a name shared by two arrows on
	// one line does not resolve to the wrong body.
	if (rightPlace && rightPlace.path && (!rightPlace.line || rightPlace.column == null)) {
		const entry = entryOf(index, rightPlace);
		if (entry) rightPlace = { ...rightPlace, line: rightPlace.line ?? entry.line, endLine: rightPlace.endLine ?? entry.endLine, column: rightPlace.column ?? entry.column };
	}
	const right = spanForPlace(repoRoot, rightPlace);
	if (!left || !right || left.missing || right.missing) return null;

	const compared = diff.diffSpans({ startLine: left.startLine, lines: left.lines }, { startLine: right.startLine, lines: right.lines });
	const annotated = annotateRows(compared.rows);
	// WHICH rows are NOT shown on the board: everything folded behind a `fold` row.
	// Gluing is decided on what the reader SEES, so a gap made entirely of these rows is
	// adjacency — a matched pair is not torn apart by an unchanged run hidden behind a
	// fold. `hidden` is addressed per side, exactly like every other lane.
	const hiddenLines: Set<number>[] = [new Set(), new Set()];
	const markHidden = (rows) => {
		for (const row of rows ?? []) {
			if (row.type !== "fold") continue;
			for (const inner of row.rows ?? []) {
				if (inner.type === "fold") {
					markHidden([inner]);
					continue;
				}
				for (const column of [0, 1]) {
					const cell = inner.cells?.[column] ?? (column === 0 ? inner.left : inner.right);
					if (cell?.no != null) hiddenLines[column].add(Number(cell.no));
				}
			}
		}
	};
	markHidden(annotated.rows);
	const hidden = { left: hiddenLines[0], right: hiddenLines[1] };
	// The pair's cells exposed GENERICALLY: a row carries `cells: [...]` in column
	// order, and the pair carries `columns: [{path}, …]`. This is the only place the
	// 2-column source schema (`left`/`right`) is known; everything downstream —
	// the adapter and code-diff — addresses columns by INDEX ("0","1",…).
	const withCells = (row) =>
		row.type === "fold" && Array.isArray(row.rows) ? { ...row, rows: row.rows.map(withCells) } : { ...row, cells: [row.left, row.right] };
	const columns = [{ path: finding.left.path }, { path: finding.right?.path }];
	// Which part of the declaration each row is — named here, once, so the page
	// prints a label instead of inventing one from the row text.
	//
	// ONLY the declaration is labelled. `try`, `const`, `return` are the STRUCTURE
	// matcher's business, and putting them in this list mixed two groups inside
	// one tab: the signature scores parameter roles, the return kind and the name
	// words — it never looks at a `try`.
	const texts = (pick) => annotated.rows.map((row) => (row[pick]?.words ? row[pick].words.map((word) => word.text).join("") : (row[pick]?.text ?? "")));
	const declaration = declarationOf({ left: texts("left"), right: texts("right") });
	const wanted = (finding.confidence ?? 0) >= EXPANSION_MIN_CONFIDENCE ? MAX_EXPANSIONS_PER_PAIR : 0;
	const analysis: any = analyze(candidateOf(candidates, finding.left, expectedReturnType(finding, 0)), candidateOf(candidates, finding.right, expectedReturnType(finding, 1)));

	// STRUCTURE and CONTROL FLOW also get lanes: a lane per kind of node that both
	// sides write on some line. Structure reads every kind of the body, control flow
	// only its own vocabulary (branches, loops, returns, calls) — the two groups keep
	// their own questions, and both now address ROWS instead of only scoring them.
	const lanesOf = (leftCandidate, rightCandidate, filter, group) => {
		if (!leftCandidate?.tree || !rightCandidate?.tree) return [];
		// WHERE a construct is written comes from the TREE, not from the text: the node
		// carries its line and its 1-based column, so a lane names the same position the
		// parser named. Nothing here searches a line for a word — one vocabulary, one
		// answer, the same for every kind of node.
		const lineTexts: RowTexts = [0, 1].map((column) => {
			const map = new Map();
			// A cell is either plain `text` or a word diff (`words`); both expose the text.
			const textOfCell = (cell) => (cell == null ? "" : cell.words ? cell.words.map((word) => word.text).join("") : (cell.text ?? ""));
			for (const row of annotated.rows) {
				const cell = row.cells?.[column] ?? (column === 0 ? row.left : row.right);
				if (cell && cell.no != null) map.set(String(cell.no), textOfCell(cell));
			}

			return map;
		});
		// The width of the token that STARTS at the node's column — how many characters
		// the reader sees under the mark. Measured from the known position, never found
		// by scanning the line: `const` is 5 characters because it starts there.
		const widthAt = (column, line, at) => {
			if (at == null) return null;
			const text = (lineTexts[column].get(line) ?? "").slice(at - 1);
			const token = /^(?:[A-Za-z_$][\w$]*|=>|\?|\.\.\.)/.exec(text);
			if (token) return token[0].length;

			return 1;
		};

		// WHICH occurrences correspond. Every kind pairs the k-th with the k-th: the
		// construct is the same construct whatever it is named, and the NUMBERING beside it
		// does exactly the same — a step that gets a number must get a lane, or the board
		// numbers a correspondence it does not draw.
		const pairsOf = (kind, left, right) => {
			const count = Math.min(left.length, right.length);

			return Array.from({ length: count }, (_, index) => [left[index], right[index]]);
		};

		const leftSites = sitesByKind(leftCandidate.tree, filter);
		const rightSites = sitesByKind(rightCandidate.tree, filter);
		// ONE SITE PER LINE: two nodes of a kind can start on the same line, and a lane
		// addresses a ROW. Counting the second one shifted the pairs.
		const byLine = (sites) => {
			const seen = new Map();
			for (const site of [...(sites ?? [])].sort((a, b) => a.line - b.line)) {
				const kept = seen.get(site.line);
				if (kept === undefined) seen.set(site.line, site);
				else if (kept.column === null && site.column !== null) seen.set(site.line, site);
			}

			return [...seen.values()].sort((a, b) => a.line - b.line);
		};
		const lanes = [];
		// TWO QUESTIONS, ONE SHAPE.
		//
		// STRUCTURE asks HOW MANY: one lane per kind, `call · 71%`, with the k-th
		// occurrence on the left joined to the k-th on the right — as SEGMENTS, never as
		// one rope over min..max.
		//
		// CONTROL FLOW asks IN WHAT ORDER: the SAME entities row by row, one lane per
		// step — the k-th `if` to the k-th `if`. Merging them here would destroy the
		// only thing this group is about, so each step is its own single-pair segment.
		const perStep = group === "controlFlow";
		// A one-sided occurrence is a green STUB. It is emitted for every kind, before
		// and regardless of the lane's own percentage, so a member that exists on one
		// side only is never invisible on the board.
		const stubsOf = (kind, leftItems, rightItems, pairedCount, word) => {
			const stubs = [];
			for (const site of leftItems.slice(pairedCount)) stubs.push(stubConnection(`${group}:${kind}:stub:0:${site.line}`, word, "0", site.line));
			for (const site of rightItems.slice(pairedCount)) stubs.push(stubConnection(`${group}:${kind}:stub:1:${site.line}`, word, "1", site.line));

			return stubs;
		};

		for (const kind of new Set([...leftSites.keys(), ...rightSites.keys()])) {
			const leftItems = byLine(leftSites.get(kind));
			const rightItems = byLine(rightSites.get(kind));
			const paired = pairsOf(kind, leftItems, rightItems);

			const marksOf = (site, index) => {
				if (site.column === null) return [];
				const line = String(site.line);
				// BOTH brackets: the opening one on the row the construct starts, the closing
				// one on the row it ends — a destructuring pattern, an object or an array is
				// often written over several lines, and the closing `}` / `]` is part of the
				// construct, not somebody else's row.
				if (kind === "var-destr" || kind === "object" || kind === "array") {
					const braces = [{ column: index, line, from: site.column - 1, to: site.column }];
					if (typeof site.columnEnd === "number") {
						braces.push({ column: index, line: String(site.endLine ?? site.line), from: site.columnEnd - 1, to: site.columnEnd });
					}

					return braces;
				}
				const width = widthAt(Number(index), line, site.column);
				if (width === null) return [];
				const to = typeof site.columnEnd === "number" ? site.columnEnd : site.column - 1 + width;

				return [{ column: index, line, from: site.column - 1, to }];
			};

			if (perStep) {
				// A declaration lane is NAMED by its keyword: `const`, `let`, `var` are three
				// different constructs, so the caption says which one and not `var:const`.
				// A step is matched or not — there is no share to print.
				const word = flowWord(kind);
				for (const [at, [leftSite, rightSite]] of paired.entries()) {
					const segments = segmentPairs([{ left: leftSite.line, right: rightSite.line }]);
					lanes.push({
						connectionId: `${group}:${kind}:${at + 1}`,
						label: word,
						tone: "same",
						segments,
						ends: segmentsToEnds(segments),
						marks: [...marksOf(leftSite, "0"), ...marksOf(rightSite, "1")],
					});
				}
				lanes.push(...stubsOf(kind, leftItems, rightItems, paired.length, word));
				continue;
			}

			// EVERY matched construct is drawn, at ANY share: a fact the matcher
			// counted in the numerator must never be invisible on the board. One-sided
			// members are stubs (below), so numerator + denominator are all on screen.
			const word = flowWord(kind);
			lanes.push(...stubsOf(kind, leftItems, rightItems, paired.length, word));

			// The k-th occurrence on the left is the k-th on the right, and ADJACENT
			// SAME-TEXT pairs glue into segments while a gap (or another text) splits them.
			// One lane, one label, many segments: unmatched rows between two matches are
			// never spanned, and a row whose twin's text differs is never glued to it.
			const segments = segmentPairs(paired.map(([left, right]) => ({ left: left.line, right: right.line })), {}, lineTexts);
			if (segments.length > 0) lanes.push({
				connectionId: `${group}:${kind}:1`,
				// The caption is the piece, and its share ONLY when it differs: `call · 38%`,
				// plain `call` at an exact match. One source for the board and the CLI.
				label: countLabel(flowWord(kind), leftItems.length, rightItems.length),
				tone: "same",
				segments,
				ends: segmentsToEnds(segments),
				marks: paired.flatMap(([left, right]) => [...marksOf(left, "0"), ...marksOf(right, "1")]),
			});
		}

		return lanes;
	};
	const leftCandidate = candidateOf(candidates, finding.left, expectedReturnType(finding, 0));
	const rightCandidate = candidateOf(candidates, finding.right, expectedReturnType(finding, 1));
	// STRUCTURE is about CONSTRUCTS: the SAME kind set the structure matcher scores
	// (`STRUCTURAL_KINDS`), so the lanes the board draws are exactly the facts the
	// numerator and denominator were counted from.
	const STRUCTURE_KINDS = new Set([...STRUCTURAL_KINDS]);
	const structureConnections = lanesOf(leftCandidate, rightCandidate, STRUCTURE_KINDS, "structure");
	const controlFlowConnections = lanesOf(leftCandidate, rightCandidate, FLOW_KINDS, "controlFlow");

	// ── NOTES ────────────────────────────────────────────────────────────────
	//
	// A bare NUMBER, pinned with a RELATIVE position above the row — never a column
	// of its own in the middle of the board. The number stands over the place it
	// counts:
	//   Structure    — how many ARGUMENTS the call passes, over its argument list:
	//                  `1` over `f(a)`, `2` over `f(a, b)`.
	//   Control flow — the number of the STEP, over the row it starts on.
	// Tabs are INDENTATION: one character in the line, several columns on screen. A note
	// or a mark is addressed by a COLUMN, so an index is expanded to the columns the row
	// really occupies (the board renders a tab as 2 columns).
	const TAB = 2;
	const textOfCell = (cell) => (cell == null ? "" : cell.words ? cell.words.map((word) => word.text).join("") : (cell.text ?? ""));
	const lineTexts: RowTexts = [0, 1].map((column) => {
		const map = new Map();
		for (const row of annotated.rows) {
			const cell = row.cells?.[column] ?? (column === 0 ? row.left : row.right);
			if (cell && cell.no != null) map.set(String(cell.no), textOfCell(cell));
		}

		return map;
	});
	const columnOfIndex = (text, index) => {
		let column = 0;
		for (let at = 0; at < index && at < text.length; at += 1) column += text[at] === "\t" ? TAB : 1;

		return column;
	};
	const notesOf = () => {
		const empty = () => ({ 0: {}, 1: {} });
		const structure = empty();
		const controlFlow = empty();
		for (const [candidate, column] of [[leftCandidate, 0], [rightCandidate, 1]]) {
			const calls = candidate?.tree ? sitesByKind(candidate.tree, new Set(["call"])).get("call") ?? [] : [];
			for (const site of calls) {
				if (site.column === null || site.column === undefined) continue;
				// Only a call that actually PASSES something: `f()` and `f(a)` say nothing a
				// number could add, so the number appears from two arguments up.
				if ((site.arity ?? 0) <= 1) continue;
				const line = String(site.line);
				const list = structure[column][line] ?? [];
				list.push({
					from: columnOfIndex(lineTexts[column].get(line) ?? "", site.column - 1),
					text: String(site.arity),
					title: `${site.arity} arguments passed`,
				});
				structure[column][line] = list;
			}
			// Control flow has NO number above a row: its numbering is ONE column in the
			// middle of the board (`flowNumbers`), so a per-row copy would be a second
			// numbering of the same thing.
		}

		return { structure, controlFlow };
	};
	const notes = notesOf();

	// ── THE ORDER OF THE RUN ─────────────────────────────────────────────────
	//
	// The COUNTER of control flow is how many steps are common CONSECUTIVELY: `const`,
	// `new`, `if`, `try` written exactly the same way, one after another, on both sides.
	// So the numbering covers the common run and stops at the first step that does not
	// match — a step that only one side has gives neither a number nor a ribbon.
	const flowNumbers = (() => {
		const stepsOf = (candidate) => [...(candidate?.controlFlow?.sequenceSites ?? [])].sort((a, b) => a.line - b.line || (a.column ?? 0) - (b.column ?? 0));
		const leftSteps = stepsOf(leftCandidate);
		const rightSteps = stepsOf(rightCandidate);
		// THE SAME WALK THE SCORE USES (`alignSteps`), WITH THE SAME RARITY WEIGHTS: a
		// numbered step is a counted step, and a rare step anchors the run before a
		// frequent one — `if`/`return` ahead of `var`/`call`. The KEY is the bare step
		// kind, the same fact identity the matcher and structure compare.
		const keyOf = (step) => step.kind;
		const leftKeys = leftSteps.map(keyOf);
		const rightKeys = rightSteps.map(keyOf);
		const pairs = alignSteps(leftKeys, rightKeys, weightsOf(leftKeys, rightKeys));
		return pairs.map(([at, other], index) => {
			const step = leftSteps[at];
			const twin = rightSteps[other];

			return {
				id: `s:${step.line}:${index}`,
				text: String(index + 1),
				// The MIDDLE column prints this: a declaration shows its keyword.
				kind: flowWord(step.kind),
				left: String(step.line),
				right: String(twin.line),
				leftStep: step,
				rightStep: twin,
			};
		});
	})();

	// WHICH token each step IS (`if`, `try`, `call`…), per row and column. Control flow
	// draws no lanes, so these ranges are the only thing that says where a step sits.
	const flowMarks = (() => {
		const out = { 0: {}, 1: {} };
		// The mark is the WHOLE construct the step is: `const` … `;`, `{` … `}` for a
		// destructuring pattern, the argument list of a call. A construct written over
		// several rows has TWO ends, each marked on its own row — a range cannot cross a row.
		const add = (column, line, from, to) => {
			if (line === null || from === null) return;
			const text = lineTexts[column].get(String(line)) ?? "";
			const end = Math.min(to, text.length);
			if (end <= from) return;
			const list = out[column][String(line)] ?? [];
			list.push({ from, to: end });
			out[column][String(line)] = list;
		};
		const markOf = (site, column) => {
			if (!site || site.column === null || site.column === undefined) return;
			const line = String(site.line);
			// A mark is a CHARACTER RANGE inside the row text, and the text still carries its
			// tabs: the parser counts a tab as one character, so the mark is written with the
			// same count. Expanding tabs here shifted every mark one character right — that is
			// where `onst`, `ew` and `f` came from.
			const from = site.column - 1;
			// Multi-row construct: the opening token here, the closing token there.
			if (typeof site.endLine === "number" && String(site.endLine) !== line && typeof site.columnEnd === "number") {
				const endLine = String(site.endLine);
				add(column, line, from, from + 1);
				add(column, endLine, site.columnEnd - 1, site.columnEnd);

				return;
			}
			const to = typeof site.columnEnd === "number" ? site.columnEnd : from + 1;
			add(column, line, from, to);
		};
		for (const row of flowNumbers) {
			markOf(row.leftStep, 0);
			markOf(row.rightStep, 1);
		}

		return out;
	})();
	// Name sites by COLUMN index, not by a left/right key. The data says only WHICH
	// id belongs to WHICH connection: a connectionId plus the ids of each column.
	// Nothing here groups ids, splits runs or knows how many rows a block covers —
	// that is the view's business. The words for a kind come with each site, from
	// the syntax kind that produced it — there is no table to keep in sync.
	const names = analysis?.signature?.names;
	const connections = [];
	// WHICH ROWS BREAK a lane, per column: `differs` on the row, `same` (absent) on
	// the rest of it. The row's own tone, so the board paints it without being told
	// about a second list of ids.
	let rowTones = [];
	if (names) {
		names.byColumn = [names.sites?.left ?? [], names.sites?.right ?? []];
		// Shared words of each function name, WITH their columns. Always an array;
		// one name can contribute 1 word, or several.
		names.byColumnWords = [names.wordSites?.left ?? [], names.wordSites?.right ?? []];

		// THE DECLARATION HEAD, per column: the row(s) the function's own signature is
		// written on (its name, parameters, return type). A body lane must never absorb
		// the head — gluing a body property to a return-type member on the head row drew
		// a ribbon from the function declaration into the body. The head is a boundary.
		const headLines = names.byColumn.map((sites) => {
			const set = new Set();
			for (const site of sites ?? []) {
				if (site.head && site.head.line != null) set.add(Number(site.head.line));
			}

			return set;
		});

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
			const perColumn = names.byColumn.map((sites) => (sites ?? []).filter((site) => site.name === name && site.line != null));
			if (perColumn.some((sites) => sites.length === 0)) continue;
			// The category both sides declare the name as — `parameters`, `variable declarations`.
			const kinds = [...new Set(perColumn[0].map((site) => site.kind).filter((kind) => perColumn.every((sites) => sites.some((site) => site.kind === kind))))];
			for (const kind of kinds) {
				const ends = perColumn.map((sites, column) => ({
					column: String(column),
					items: [...new Set(sites.filter((site) => site.kind === kind).map((site) => String(site.line)))].sort((a, b) => Number(a) - Number(b)),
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
		// The same place the board paints it: the row that breaks the lane.
		rowTones = names.byColumn.map(() => ({}));
		// ONE PASS PER CATEGORY: `property assignments` on one row are the same block even
		// when a `variable declarations` lane is written on that very row between them.
		const byText = new Map();
		for (const lane of named) {
			const list = byText.get(lane.text) ?? [];
			list.push(lane);
			byText.set(lane.text, list);
		}
		const glued = [];
		for (const lanes of byText.values()) {
			const runs = [];
			const orphans = orphansOf(lanes[0]?.kind);
			for (const lane of lanes) {
				const last = runs[runs.length - 1];
				const joins =
					last !== undefined &&
					lane.ends.every((end, at) => {
						const previous = last.ends[at];
						if (previous === undefined) return false;
						const from = Math.max(...previous.items.map(Number));
						const to = Math.min(...end.items.map(Number));
						// THE HEAD IS A WALL. A lane that would span the declaration head and the
						// body (a return-type member on the head row glued to a body property) is
						// two different subjects, never one block — refuse the merge outright.
						const heads = headLines[Number(end.column)] ?? new Set();
						const all = [...previous.items.map(Number), ...end.items.map(Number)];
						if (all.some((line) => heads.has(line)) && all.some((line) => !heads.has(line))) return false;
						if (to - from <= 1) return true;
						// A gap is only a BREAK of the block when it contains a SHOWN row that nothing
						// accounts for. A folded row is not shown, so it is not a divergence: two
						// names separated only by folded rows are adjacent on screen. The rows that
						// break the correspondence (`orphans`) are also accounted for.
						const lines = orphans.get(Number(end.column)) ?? new Map();
						const hiddenHere = hiddenLines[Number(end.column)] ?? new Set();
						for (let line = from + 1; line < to; line += 1) {
							if (hiddenHere.has(line)) continue;
							if (!lines.has(line)) return false;
						}

						return true;
					});
				if (!joins) {
					runs.push({ connectionId: lane.connectionId, kind: lane.kind, text: lane.text, names: new Set([lane.name]), ends: lane.ends.map((end) => ({ column: end.column, items: [...end.items] })) });
					continue;
				}
				last.names.add(lane.name);
				last.ends = last.ends.map((end, at) => ({
					column: end.column,
					items: [...new Set([...end.items, ...lane.ends[at].items])].sort((a, b) => Number(a) - Number(b)),
				}));
			}
			glued.push(...runs);
		}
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

				return { column: end.column, items: [...new Set([...end.items, ...extra])].sort((a, b) => Number(a) - Number(b)) };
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
			for (const stub of lane.stubLines) connections.push(stubConnection(`${lane.connectionId}:stub:${stub.column}:${stub.line}`, lane.label, stub.column, stub.line));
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
		const wordLines = (sites) => [...new Set((sites ?? []).filter((word) => word.line != null).map((word) => String(word.line)))].sort((a, b) => Number(a) - Number(b));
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
		const wordMarks = (sites, column) => [...wordRangesOf(sites)].map(([line, range]) => ({ column: String(column), line: String(line), from: range.from, to: range.to }));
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

		// The RETURN itself. A name says which keys an object has; it says nothing about
		// handing that object back. The two `return` lines are the same value and belong
		// together, so they are a connection like any other.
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
				const segments = segmentPairs(same.map((pair) => ({ left: pair.left, right: pair.right })), hidden, lineTexts);
				const ends = segmentsToEnds(segments);
				if (segments.length > 0 && ends.every((end) => end.items.length > 0)) {
					// The lane's number is the CORRESPONDENCE of the returns — the same shape is
					// 100% and prints nothing, a partial one prints its share. An evidence
					// coefficient here read as "36% similar" over identical returns.
					const share = same.length / returns.pairs.length;
					const text = wordOf("returns", same.length);
					connections.push({ connectionId: "same:return", label: share >= 1 ? text : `${text} · ${percentOf(share)}%`, tone: "same", ends, segments, marks: expressionMarks });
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
				if (pair.left?.line != null) connections.push(stubConnection(`same:return:stub:0:${pair.left.line}`, wordOf("returns", 1), "0", pair.left.line));
				if (pair.right?.line != null) connections.push(stubConnection(`same:return:stub:1:${pair.right.line}`, wordOf("returns", 1), "1", pair.right.line));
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

		// ── THE REST OF THE SIGNATURE SCORE, ON THE BOARD ──────────────────────
		//
		// The name lanes and the returns lane are not the whole signature score: the
		// POSITIONAL PARAMETER TYPES and the DECLARED RETURN TYPE count too. They are
		// drawn with the SAME machinery — a segment pair, marks where the type sits —
		// so the reader can point at every percent instead of trusting the CLI text.
		//
		// The matcher scores INFERRED types (the checker resolved them from a
		// contextual position) as facts, so they must be drawn too. When a type has
		// no WRITTEN range, the fact is anchored to the nearest written anchor the
		// parser always has: the parameter NAME, or the declaration HEAD row.
		//
		// Whether two types matched is the MATCHER'S answer (`typeSame` / `same`),
		// never a second text comparison: a deep-equal inferred `boolean` counted in
		// the numerator must draw as a lane, not as a mismatch.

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
						marks: [{ ...leftAnchor, twin: { column: "1", line: rightAnchor.line, from: rightAnchor.from, to: rightAnchor.to } }, { ...rightAnchor, twin: { column: "0", line: leftAnchor.line, from: leftAnchor.from, to: leftAnchor.to } }],
					});
				} else if (leftAnchor && leftParam.line != null) connections.push(stubConnection(`same:param-type:${at + 1}:stub:0`, label, "0", leftParam.line));
				else if (rightAnchor && rightParam.line != null) connections.push(stubConnection(`same:param-type:${at + 1}:stub:1`, label, "1", rightParam.line));
			} else {
				// UNMATCHED, or a position only ONE side declares: a green stub on each
				// side that carries the fact. The fact was scored, so it is drawn.
				const label = paramTypeLabel(inferred);
				if (leftParam && leftParam.line != null) connections.push(stubConnection(`same:param-type:${at + 1}:stub:0`, label, "0", leftParam.line));
				if (rightParam && rightParam.line != null) connections.push(stubConnection(`same:param-type:${at + 1}:stub:1`, label, "1", rightParam.line));
			}
		}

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
		const leftRole = analysis?.signature?.left?.returns?.role ?? null;
		const rightRole = analysis?.signature?.right?.returns?.role ?? null;
		const roleNote = leftRole == null || rightRole == null ? "" : leftRole === rightRole ? " · role same" : " · role differs";
		// A fact is INFERRED when it exists but has no written range on that side.
		const leftReturnInferred = Boolean(returnFact?.leftPresent) && writtenLeftReturn === null;
		const rightReturnInferred = Boolean(returnFact?.rightPresent) && writtenRightReturn === null;
		const returnInferred = leftReturnInferred || rightReturnInferred;
		const returnTypeLabel = () => {
			// Category + role only. The two types were dumped as
			// `promise<{…}> ≡ promise<{…}>` — the code already shows them.
			if (!returnInferred) return `return type${roleNote}`;

			return `return type (inferred)${roleNote}`;
		};
		const leftReturnPresent = Boolean(returnFact?.leftPresent);
		const rightReturnPresent = Boolean(returnFact?.rightPresent);
		if (leftReturnPresent && rightReturnPresent && returnFact?.same) {
			const label = returnTypeLabel();
			if (leftReturn && rightReturn) {
				const segments = segmentPairs([{ left: leftReturn.line, right: rightReturn.line }]);
				connections.push({
					connectionId: "same:return-type",
					label,
					tone: "same",
					segments,
					ends: segmentsToEnds(segments),
					marks: [{ ...leftReturn, twin: { column: "1", line: rightReturn.line, from: rightReturn.from, to: rightReturn.to } }, { ...rightReturn, twin: { column: "0", line: leftReturn.line, from: leftReturn.from, to: leftReturn.to } }],
				});
			} else if (leftReturn) connections.push(stubConnection("same:return-type:stub:0", label, "0", leftReturn.line));
			else if (rightReturn) connections.push(stubConnection("same:return-type:stub:1", label, "1", rightReturn.line));
		} else {
			// UNMATCHED declared return type (or present on one side only): a green stub
			// on each side that carries the fact. Scored, so drawn.
			const label = returnTypeLabel();
			if (leftReturnPresent && leftReturn) connections.push(stubConnection("same:return-type:stub:0", label, "0", leftReturn.line));
			if (rightReturnPresent && rightReturn) connections.push(stubConnection("same:return-type:stub:1", label, "1", rightReturn.line));
		}
	}
	const leftText = left.lines.map((l) => l.text).join("\n");	const expansions = wanted
		? expansionsFor({ leftPath: finding.left.path, rightPath: finding.right?.path, leftText, index, source, repoRoot, diff })
				.slice(0, wanted)
				.map((ex) => ({ name: ex.name, identical: ex.identical, counts: ex.counts, left: side(ex.left), right: side(ex.right), rows: annotateRows(ex.rows).rows.map(withCells) }))
		: [];

	// THE CONSOLE BLOCK for this finding, verbatim: the same string `cli-report`
	// prints there, rendered here. One function, one block — nothing reassembled.
	const cli = findingText(finding, candidates);

	return {
		findingId: finding.id,
		kind: finding.kind,
		// id → connectionId, and nothing else.
		connections,
		// The same for the other two groups: their own lanes, by their own question.
		structureConnections,
		controlFlowConnections,
		// The numbers pinned above the rows, per tab and per column: a relative
		// position inside the row, never a column of its own.
		notes,
		// Control flow's ONE numbering, in the middle of the board: the run is the same
		// on both sides, so the step number is written once.
		flowNumbers,
		// The token that IS each step, per row: the flow draws no lanes, only these.
		flowMarks,
		// Where a lane is not 100%: the row that breaks it, by column and id.
		rowTones,
		columns,
		left: side(left),
		right: side(right),
		rows: annotated.rows.map(withCells),
		counts: compared.counts,
		// How many rows each group can / cannot tell apart — the number the
		// header shows next to the group's score, so a 0.12 is two green rows
		// out of eleven, not a mystery.
		marks: annotated.counts,
		// The picture behind each score: signature / structure / flow / AST.
		analysis,
		cli,
		// Name → rows. The signature tab draws these and nothing it made up.
		declaration,
		expansions,
	};
};

const countBy = (findings, key) => {
	const map = new Map();
	for (const finding of findings) map.set(finding[key], (map.get(finding[key]) ?? 0) + 1);

	return [...map.entries()].map(([value, count]) => ({ value, count }));
};

const collectOverviewData = ({ comp, repoRoot, config = {}, catalogPath = null, notices = [], generatedAt }: any) => {
	const findings = comp.findings ?? describeComp(comp);
	const index = buildIndex([...(comp.appUtils ?? []), ...(comp.canonUtils ?? [])]);
	// ONE unique key per candidate (`path#name@line:column`), so two anonymous
	// arrows on the same line no longer overwrite each other and the analysis is
	// built from the SAME body the matcher scored.
	const candidates = candidateIndex([...(comp.appUtils ?? []), ...(comp.canonUtils ?? [])]);

	const pairs = [];
	const pairsById = new Map();
	for (const finding of findings) {
		if (!DIFFABLE.has(finding.kind)) continue;
		const pair = buildPair({ finding, index, repoRoot, candidates });
		if (!pair) continue;
		pairs.push(pair);
		pairsById.set(finding.id, pair.findingId);
	}

	// ── CLUSTER PAIRS ───────────────────────────────────────────────────────
	//
	// A cross-file copy cluster is a GROUP, and a group the reader cannot open is
	// only a number. Every cluster gets a diff between its REPRESENTATIVE (the first
	// member) and EACH OTHER MEMBER — all of them, not a capped sample: a cluster has
	// at most a couple dozen members, and the reader must be able to switch the right
	// column through every one of them (largest clusters first).
	//
	// Each pair is a `clusterPair` finding; it carries the cluster's WHOLE member
	// list, so the pair screen can show a switcher that swaps only the right column
	// while the representative stays pinned on the left.
	const clusterPairFindings = [];
	const firstPairOfCluster = new Map();
	const rankedClusters = (comp.appClusters ?? [])
		.map((cluster, clusterIndex) => ({ cluster, clusterIndex }))
		.sort((a, b) => (b.cluster.members?.length ?? 0) - (a.cluster.members?.length ?? 0));
	for (const { cluster, clusterIndex } of rankedClusters) {
		const members = cluster.members ?? [];
		if (members.length < 2) continue;
		const [representative, ...others] = members;
		const clusterId = `cluster:${cluster.name}#${clusterIndex}`;
		const clusterConfidence = members.reduce((min, member) => Math.min(min, member.confidence ?? 1), 1);
		const memberList = others.map((member, at) => ({
			id: `clusterPair:${cluster.name}#${clusterIndex}:${at}`,
			index: at,
			name: member.name ?? null,
			path: member.path,
			line: member.line ?? null,
			endLine: member.endLine ?? member.line ?? null,
			confidence: Number.isFinite(member.confidence) ? member.confidence : null,
		}));
		for (const memberEntry of memberList) {
			const member = others[memberEntry.index];
			const confidence = Math.min(representative.confidence ?? 1, member.confidence ?? 1);
			const clusterMeta = kindOf(KIND.Cluster);
			const finding = {
				id: memberEntry.id,
				kind: KIND.Cluster,
				// Hidden from the flat Findings list and the summary counts: it is a
				// view of a cluster, not a finding of its own.
				clusterPair: true,
				clusterId,
				clusterConfidence,
				clusterMembers: memberList,
				memberIndex: memberEntry.index,
				label: clusterMeta.label,
				color: clusterMeta.color,
				confidence: Number.isFinite(confidence) ? confidence : null,
				message: `cross-file copy in cluster \`${cluster.name}\``,
				fix: { text: "" },
				left: { name: representative.name ?? null, path: representative.path, line: representative.line ?? null, endLine: representative.endLine ?? representative.line ?? null, column: representative.column ?? null },
				right: { name: member.name ?? null, path: member.path, line: member.line ?? null, endLine: member.endLine ?? member.line ?? null, column: member.column ?? null },
			};
			const pair = buildPair({ finding, index, repoRoot, candidates });
			if (!pair) continue;
			pairs.push(pair);
			pairsById.set(memberEntry.id, memberEntry.id);
			clusterPairFindings.push({ ...finding, hasPair: true });
			if (!firstPairOfCluster.has(clusterId)) firstPairOfCluster.set(clusterId, memberEntry.id);
		}
	}

	// A cluster finding names no place of its own; its number is the WEAKEST link of its
	// members, so the Findings list can print a real confidence for the row.
	const clusterConfidenceOf = (finding) => (Array.isArray(finding.members) && finding.members.length > 0 ? finding.members.reduce((min, member) => Math.min(min, member.confidence ?? 1), 1) : null);
	const withPair = [
		...findings.map((finding) => {
			const isCluster = finding.kind === KIND.Cluster;
			const representative = isCluster && Array.isArray(finding.members) && finding.members.length > 0 ? finding.members[0] : null;
			return {
				...finding,
				// A cluster names no place of its own: its LEFT side is the representative
				// member, so the Findings row prints a real name instead of `—`.
				...(isCluster && representative ? { left: finding.left ?? representative } : {}),
				hasPair: pairsById.has(finding.id),
				pairId: firstPairOfCluster.get(finding.id) ?? null,
				...(isCluster ? { clusterConfidence: clusterConfidenceOf(finding) } : {}),
			};
		}),
		...clusterPairFindings,
	];
	// A TRASH one-liner opens on its own: the function body is the evidence, and a
	// two-column diff would have an empty side. The body is attached here so the
	// pair screen can print it without a second read of the repo.
	for (const finding of withPair) {
		if (finding.kind !== KIND.Trash || !finding.left?.path) continue;
		const span = spanForPlace(repoRoot, finding.left);
		if (span && !span.missing) finding.code = span.lines.map((line) => line.text).join("\n");
	}
	// Findings are ordered by OVERALL confidence, highest first (1.00 at the top,
	// the weakest at the bottom) — the same order every screen inherits.
	withPair.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));

	// The summaries count the findings themselves, never the extra pair views of a
	// cluster.
	const listed = withPair.filter((finding) => !finding.clusterPair);
	const groups = buildGroups(listed);
	const folders = buildFolders(listed);
	const folderCount = (node) => 1 + node.children.reduce((sum, child) => sum + folderCount(child), 0);
	const roots = new Set(findings.map((f) => (f.left?.path ?? "").split("/")[0]).filter(Boolean));
	// The formula the verdict uses, with the engine's defaults filled in when the
	// consumer's config does not override them: the page explains the real numbers.
	const weights = { ...DEFAULT_WEIGHTS, ...(config.weights ?? {}) };
	const thresholds = { ...DEFAULT_THRESHOLDS, ...(config.thresholds ?? {}) };

	return {
		meta: {
			tool: pkg.name,
			version: pkg.version,
			repoRoot,
			repoName: path.basename(repoRoot),
			generatedAt: generatedAt ?? new Date().toISOString(),
			catalogPath: catalogPath ? path.relative(repoRoot, catalogPath) : null,
			utilsFolder: config.utilsFolder ?? [],
			weights,
			thresholds,
			filesScanned: comp.files ?? 0,
			canonCount: comp.canonCount ?? 0,
			appCount: comp.appCount ?? 0,
			roots: [...roots],
			// What the run could NOT read. A caveat, not a finding: it is shown as
			// a banner on every screen so a partial answer is never read as a full
			// one.
			notices,
		},
		stats: {
			findings: listed.length,
			duplicates: listed.filter((f) => f.kind === KIND.Duplicate).length,
			similar: listed.filter((f) => f.kind === KIND.Similar).length,
			parts: listed.filter((f) => f.kind === KIND.Part).length,
			missing: listed.filter((f) => f.kind === KIND.Missing).length,
			clusters: listed.filter((f) => f.kind === KIND.Cluster).length,
			trash: listed.filter((f) => f.kind === KIND.Trash).length,
			dropped: listed.filter((f) => f.kind === KIND.Dropped).length,
			pairs: pairs.length,
			groups: groups.length,
			folders: folderCount(folders),
		},
		byKind: countBy(listed, "kind"),
		// The legend the page prints: one entry per comparison group, with the
		// colour that group uses in every bar and highlighted row.
		signals: SIGNALS.map((s) => ({ key: s.key, label: s.label, short: s.short, color: s.color, what: s.what })),
		findings: withPair,
		pairs,
		groups,
		folders,
		decisions: { weights, thresholds },
		utilsFolder: config.utilsFolder ?? [],
	};
};

export {  collectOverviewData, spanForPlace, annotateRows, segmentPairs, segmentsToEnds  };
