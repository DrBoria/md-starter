"use strict";

import React, { useState } from "react";
import { ThemeProvider } from "styled-components";
import { Board as CodeDiff } from "@md-code/sections/code-diff/board";
import { adaptLegacyBoard } from "@md-code/sections/code-diff/model";
import { langOf, tokensOf } from "@md-code/report-shared/syntax";
import { pairTheme } from "@md-code/report-shared/pair-theme";
import { buildContractTheme } from "./contract-theme";
import { correspondencesOf } from "./diff/correspondence";
import { inkOf, columnOf } from "./diff/marks";
import { astColumnsOf, astConnectionsOf } from "./diff/ast";

export { astMatchOf } from "./diff/ast";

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

export const PairDiff = ({
	rows,
	pair,
	reveal = false,
	onReveal,
	corridor = 220,
	fit = "scroll",
	mode = "signature",
}) => {
	// Flatten the data's nesting back into plain lines; the board decides what to
	// show (a line in a connection → shown; otherwise → hidden by the board).
	const source = pair?.rows ?? rows;
	const list = source.flatMap((row) => (row.rows ? row.rows : [row]));
	const meta = pair?.columns ?? [];
	const ast = mode === "ast";
	// SWITCH on the tab: every group draws its OWN lanes, not the signature ones.
	const laneKey =
		mode === "structure" ? "structureConnections" : mode === "controlFlow" ? "controlFlowConnections" : "connections";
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
	const notesAtFor = (column) =>
		mode === "signature" || mode === "ast" ? null : (id) => pair?.notes?.[mode]?.[column]?.[String(id)] ?? [];
	// ── THE ORDER, IN THE MIDDLE ────────────────────────────────────────────
	//
	// Control flow compares ONE sequence: the same steps in the same order on both sides,
	// so the number belongs in the MIDDLE of the board, written once.
	const numbers = mode === "controlFlow" && !ast ? (pair?.flowNumbers ?? []) : [];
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
		ends: [
			{ column: "0", items: [String(step.left)] },
			{ column: "2", items: [step.id] },
			{ column: "1", items: [String(step.right)] },
		],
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
			? meta.map((_, index) =>
					columnOf(
						list,
						index,
						meta.length,
						pair,
						chosen,
						paintNames,
						marksAtFor(String(index)),
						notesAtFor(String(index)),
					),
				)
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
	const tokenize = (text, column) =>
		ast && plain.has(String(column))
			? [{ text }]
			: tokensOf(text, langOf(meta[Number(column)]?.path)).map((token) => ({
					text: token.text,
					ink: inkOf(token.type),
				}));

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
	const flowRibbons =
		mode === "controlFlow"
			? [...flowConnections, ...connections.filter((conn) => conn.tone === "differs")]
			: connections;
	const adapted = adaptLegacyBoard({
		columns,
		connections: astLinks ?? (mode === "controlFlow" ? flowRibbons : connections),
		blocks: [],
	});
	const contractTheme = buildContractTheme();

	return (
		<ThemeProvider theme={contractTheme}>
			<CodeDiff
				columns={adapted.columns}
				ribbons={adapted.ribbons}
				corridors={corridors}
				// The two trees scroll together on BOTH axes; each code column scrolls with
				// its own side; a tree never drags code sideways.
				sync={
					ast
						? [
								{ columns: ["1", "3"], axis: "xy" },
								{ columns: ["0", "4"], axis: "xy" },
								{ columns: ["0", "2", "4"], axis: "y" },
							]
						: [{ columns: columns.map((_, index) => String(index)), axis: "xy" }]
				}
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
