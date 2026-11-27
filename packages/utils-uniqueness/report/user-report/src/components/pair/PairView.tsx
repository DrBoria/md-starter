"use strict";

import React, { useState } from "react";
import { SIGNALS, signalOf } from "@md-code/utils-uniqueness/report/errorTypes/vocabulary/labels.js";
import { percentOf } from "@md-code/utils-uniqueness/evidence.js";
import { PairDiff } from "./PairDiff";
import { Detail } from "./Detail";
import { pairTheme, GUTTERS } from "@md-code/report-shared/pair-theme";
import { Frame, Bar, Tab, Dot, Chip, Legend, Head } from "./PairView.styles";

// ── THE PAIR VIEW ─────────────────────────────────────────────────────────
//
// Composition only. It builds the model once (rows → blocks), splits the rows
// into the two columns, and hands each engine its own material:
//
//   Column   — one side, own scroller, own rows
//   Board    — left column, gutter, right column, painter on top
//   Detail   — the open block, or the selected matcher
//
// Nothing here draws a line of code, a rectangle or a ribbon.

// The gutter is where ribbons and captions live. The chips change its width.
// GUTTERS is owned by @md-code/report-shared (shared with eu/cu).
// The AST tab has five columns: code, tree, corridor, tree, code. Its subject is
// the tree, so the trees get real width and scroll on their own; the corridor is
// narrow because a node is named by a word or two.
// The trees are context: wide enough to read a label, and the corridor is wide
// because every ribbon that leaves a tree has to be seen on its own.
const AST = { tree: 240, gutter: 340 };

/** The pair view: a signal tab bar, the diff board, and the open detail block. */
export const PairView = ({ pair, decision }) => {
	const [mode, setMode] = useState(SIGNALS[0].key);
	const [set, setSet] = useState(5);
	const [expanded, setExpanded] = useState(false);

	if (!pair) return null;

	// The board draws the diff. This view hands it COLUMNS of id-addressed items and
	// CONNECTIONS of ids — it never slices rows, never pairs a row with a row, and
	// never turns a line number into a label.
	const columns = pair.columns ?? [];
	const group = signalOf(mode);
	// The score this tab measured, as the decision maker recorded it.
	const gutter = GUTTERS[set];
	const signal = (decision?.signals ?? []).find((item) => item.key === mode) ?? null;
	const percent = (value) => `${Math.round(value * 100)}%`;
	const signatureNames = mode === "signature" ? (pair.analysis?.signature?.names ?? null) : null;

	return (
		<Frame>
			<Bar>
				{SIGNALS.map((item) => (
					<Tab
						key={item.key}
						$on={item.key === mode}
						$c={item.color}
						title={item.what}
						onClick={() => setMode(item.key)}
					>
						<Dot $c={item.color} />
						{item.label}
					</Tab>
				))}
				<Chip $on={!expanded} onClick={() => setExpanded(!expanded)} title="show every line, folded or not">
					{expanded ? "show all" : "only blocks"}
				</Chip>
				<span style={{ marginLeft: "auto", color: pairTheme.chrome.faint }}>gutter:</span>
				{[3, 4, 5].map((n) => (
					<Chip key={n} $on={n === set} onClick={() => setSet(n)} title={`${GUTTERS[n]}px`}>
						{n}
					</Chip>
				))}
			</Bar>
			<Legend>
				<span>
					<Dot $c={pairTheme.band.same} /> red = correspondence · no % = 100% duplicate · with % = a partial duplicate
					at that percent
				</span>
				<span>
					<Dot $c={pairTheme.band.diff} /> green = a member on one side only (100% unique) — same arc into an empty line
				</span>
				<span>outline = difference within a lane (same hue, outlined)</span>
				<span>no ribbon = nothing compared here</span>
				{signatureNames ? (
					<span title="names both sides declare" style={{ color: pairTheme.chrome.text }}>
						names {percent(signatureNames.score)}
						{signatureNames.words.common.length ? ` (${signatureNames.words.common.join(" + ")})` : ""} ·{" "}
						{signatureNames.common.length} declared by both
					</span>
				) : null}
				{signal ? (
					<span style={{ marginLeft: "auto", color: pairTheme.chrome.faint }}>
						{group.label} {percentOf(signal.score)}% × {signal.weight.toFixed(2)} ={" "}
						{(signal.score * signal.weight).toFixed(2)}
					</span>
				) : null}
			</Legend>
			<Head $template={columns.length === 2 ? `minmax(0, 1fr) ${gutter}px minmax(0, 1fr)` : undefined}>
				{columns.map((column, index) => (
					<React.Fragment key={column.id}>
						<div>{column.path ?? ""}</div>
						{index < columns.length - 1 ? <div /> : null}
					</React.Fragment>
				))}
			</Head>
			{/* A tab is a DIFFERENT board (2 code columns vs the 5-column AST tree). Keying
			    by mode remounts it, so the new board measures its own rows from a clean
			    state instead of inheriting the previous tab's layout — the roads always
			    find their rows, on every tab, in both directions. */}
			<PairDiff key={mode} pair={pair} mode={mode} reveal={expanded} onReveal={setExpanded} corridor={gutter} />
			<Detail pair={pair} />
		</Frame>
	);
};

export default PairView;
