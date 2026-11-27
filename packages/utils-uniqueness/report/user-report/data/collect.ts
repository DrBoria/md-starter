"use strict";

// Assemble the ONE JSON payload the overview renders. Everything the browser
// needs is computed here: the findings, their numbers, the real source of both
// sides, the line/word diff and the nested callee diffs. The React bundle stays
// dumb, and the HTML file is self-contained — openable from disk, no server, no
// network, no sidecar files.

import * as path from "node:path";
import * as pkg from "@md-code/utils-uniqueness/package.json";
import { DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS } from "@md-code/utils-uniqueness/decision-maker.js";

import { describeComp } from "@md-code/utils-uniqueness/report/errorTypes/index.js";
import { findingText } from "@md-code/utils-uniqueness/report/cli-report.js";
import { SIGNALS, kindOf, severityBadge } from "@md-code/utils-uniqueness/report/errorTypes/vocabulary/labels.js";
import { buildGroups } from "./groups";
import { buildFolders } from "./folders";
import { buildIndex, entryOf, expansionsFor } from "./calls";
import * as source from "./source";
import * as diff from "./diff";
import { annotate } from "./annotate";
import { analyze } from "@md-code/utils-uniqueness/report/matchers/index.js";
import { alignSteps, weightsOf } from "@md-code/utils-uniqueness/matcher/control-flow.js";
import { sitesByKind } from "@md-code/utils-uniqueness/normalize/tree.js";
import { candidateIndex, lookupCandidate } from "@md-code/utils-uniqueness/normalize/candidate.js";
import { countLabel } from "@md-code/utils-uniqueness/report/matchers/structure/count.js";
import { FLOW_KINDS, flowRarity, flowWord } from "@md-code/utils-uniqueness/constants.js";
import { declarationOf } from "@md-code/utils-uniqueness/report/matchers/signature/declaration.js";
import {
	KIND,
	ROW,
	MAX_EXPANSIONS_PER_PAIR,
	EXPANSION_MIN_CONFIDENCE,
	STRUCTURAL_KINDS,
	severityOf,
} from "@md-code/utils-uniqueness/constants.js";
// W2R — the ONE gluing law lives in the owner (code-diff / sections); this data
// feed only emits facts. `segmentPairs` / `pairLinesByText` are its implementation.
import { segmentPairs, type RowTexts } from "@md-code/sections/code-diff/model";
import { buildNameLanes } from "./lanes/names";
import { buildReturnLanes } from "./lanes/returns";
import { buildParamTypeLanes } from "./lanes/param-types";
import { buildReturnTypeLanes } from "./lanes/return-type";
import { countBy } from "@md-code/utils/collection";
import { segmentsToEnds, stubConnection } from "./lanes/lane-data.js";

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
//
// W2R — THE GLUING LAW LIVES IN THE OWNER (sections / code-diff), not here.
// `segmentPairs`, `pairLinesByText` and `normRowText` are imported; this data feed
// only produces FACTS. One implementation, consumed everywhere.

// One pair = one diff. The two sides are resolved from the finding's places;
// when a side has no line (a canonical named only by path) the function index
// supplies it.
//
// The payload carries the CODE ONCE: the rows hold the text, so a side is only
// `{ name, path, startLine, endLine }`. Keeping a second copy of every line made
// a real run's page 35 MB, most of it the same characters twice.
const side = (span) => ({
	name: span.name ?? null,
	path: span.path,
	line: span.line ?? span.startLine,
	startLine: span.startLine,
	endLine: span.endLine,
});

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
		if (entry)
			rightPlace = {
				...rightPlace,
				line: rightPlace.line ?? entry.line,
				endLine: rightPlace.endLine ?? entry.endLine,
				column: rightPlace.column ?? entry.column,
			};
	}
	const right = spanForPlace(repoRoot, rightPlace);
	if (!left || !right || left.missing || right.missing) return null;

	const compared = diff.diffSpans(
		{ startLine: left.startLine, lines: left.lines },
		{ startLine: right.startLine, lines: right.lines },
	);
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
		row.type === "fold" && Array.isArray(row.rows)
			? { ...row, rows: row.rows.map(withCells) }
			: { ...row, cells: [row.left, row.right] };
	const columns = [{ path: finding.left.path }, { path: finding.right?.path }];
	// Which part of the declaration each row is — named here, once, so the page
	// prints a label instead of inventing one from the row text.
	//
	// ONLY the declaration is labelled. `try`, `const`, `return` are the STRUCTURE
	// matcher's business, and putting them in this list mixed two groups inside
	// one tab: the signature scores parameter roles, the return kind and the name
	// words — it never looks at a `try`.
	const texts = (pick) =>
		annotated.rows.map((row) =>
			row[pick]?.words ? row[pick].words.map((word) => word.text).join("") : (row[pick]?.text ?? ""),
		);
	const declaration = declarationOf({ left: texts("left"), right: texts("right") });
	const wanted = (finding.confidence ?? 0) >= EXPANSION_MIN_CONFIDENCE ? MAX_EXPANSIONS_PER_PAIR : 0;
	const analysis: any = analyze(
		candidateOf(candidates, finding.left, expectedReturnType(finding, 0)),
		candidateOf(candidates, finding.right, expectedReturnType(finding, 1)),
	);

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
			const textOfCell = (cell) =>
				cell == null ? "" : cell.words ? cell.words.map((word) => word.text).join("") : (cell.text ?? "");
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
			for (const site of leftItems.slice(pairedCount))
				stubs.push(stubConnection(`${group}:${kind}:stub:0:${site.line}`, word, "0", site.line));
			for (const site of rightItems.slice(pairedCount))
				stubs.push(stubConnection(`${group}:${kind}:stub:1:${site.line}`, word, "1", site.line));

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
						braces.push({
							column: index,
							line: String(site.endLine ?? site.line),
							from: site.columnEnd - 1,
							to: site.columnEnd,
						});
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
			const segments = segmentPairs(
				paired.map(([left, right]) => ({ left: left.line, right: right.line })),
				{},
				lineTexts,
			);
			if (segments.length > 0)
				lanes.push({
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
	const textOfCell = (cell) =>
		cell == null ? "" : cell.words ? cell.words.map((word) => word.text).join("") : (cell.text ?? "");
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
		for (const [candidate, column] of [
			[leftCandidate, 0],
			[rightCandidate, 1],
		]) {
			const calls = candidate?.tree ? (sitesByKind(candidate.tree, new Set(["call"])).get("call") ?? []) : [];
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
		const stepsOf = (candidate) =>
			[...(candidate?.controlFlow?.sequenceSites ?? [])].sort(
				(a, b) => a.line - b.line || (a.column ?? 0) - (b.column ?? 0),
			);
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
	const connections = [];
	const namesLanes = buildNameLanes(analysis, lineTexts, hidden);
	connections.push(...namesLanes.connections);
	// WHICH ROWS BREAK a lane, per column: `differs` on the row, `same` (absent) on
	// the rest of it. The row's own tone, so the board paints it without being told
	// about a second list of ids.
	const rowTones = namesLanes.rowTones;
	connections.push(...buildReturnLanes(analysis, lineTexts, hidden).connections);
	connections.push(...buildParamTypeLanes(analysis, leftCandidate, rightCandidate, lineTexts).connections);
	connections.push(
		...buildReturnTypeLanes(analysis, leftCandidate, rightCandidate, lineTexts, annotated, declaration).connections,
	);
	const leftText = left.lines.map((l) => l.text).join("\n");
	const expansions = wanted
		? expansionsFor({
				leftPath: finding.left.path,
				rightPath: finding.right?.path,
				leftText,
				index,
				source,
				repoRoot,
				diff,
			})
				.slice(0, wanted)
				.map((ex) => ({
					name: ex.name,
					identical: ex.identical,
					counts: ex.counts,
					left: side(ex.left),
					right: side(ex.right),
					rows: annotateRows(ex.rows).rows.map(withCells),
				}))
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
			const clusterBadge = severityBadge(severityOf(KIND.Cluster));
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
				severity: severityOf(KIND.Cluster),
				severityLabel: clusterBadge.label,
				severityColor: clusterBadge.color,
				confidence: Number.isFinite(confidence) ? confidence : null,
				message: `cross-file copy in cluster \`${cluster.name}\``,
				fix: { text: "" },
				left: {
					name: representative.name ?? null,
					path: representative.path,
					line: representative.line ?? null,
					endLine: representative.endLine ?? representative.line ?? null,
					column: representative.column ?? null,
				},
				right: {
					name: member.name ?? null,
					path: member.path,
					line: member.line ?? null,
					endLine: member.endLine ?? member.line ?? null,
					column: member.column ?? null,
				},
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
	const clusterConfidenceOf = (finding) =>
		Array.isArray(finding.members) && finding.members.length > 0
			? finding.members.reduce((min, member) => Math.min(min, member.confidence ?? 1), 1)
			: null;
	const withPair = [
		...findings.map((finding) => {
			const isCluster = finding.kind === KIND.Cluster;
			const representative =
				isCluster && Array.isArray(finding.members) && finding.members.length > 0 ? finding.members[0] : null;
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
		if (span && !span.missing) {
			const text = span.lines.map((line) => line.text).join("\n");
			// `body` is the EVIDENCE of a one-column finding (a trash one-liner has
			// no second side). Kept apart from `code` so no screen mistakes the
			// code id for source text.
			finding.body = text;
			finding.code = text;
		}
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
			errors: listed.filter((f) => f.kind === KIND.Duplicate).length,
			warnings: listed.filter((f) => f.kind === KIND.Similar).length,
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

export { collectOverviewData, spanForPlace, annotateRows, segmentPairs, segmentsToEnds };
