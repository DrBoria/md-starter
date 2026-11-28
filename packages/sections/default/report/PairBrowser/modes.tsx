import React from "react";

import { Bar, Dot, GutterChip, Mode, NoteRight } from "./styles.js";
import { GUTTERS } from "@md-code/sections/default/report/model/gutter.js";

// ── THE MODE BAR ────────────────────────────────────────────────────────────
//
// The tabs of the pair screen, its fold control and the corridor dial. A mode is
// IN-PAGE state, not a route: the address names the pair, and a reader flips
// between what was compared of it without leaving the pair. So the bar is a row
// of buttons, not the page's `NavTabs` strip (which takes hrefs), and only the
// selected mode is mounted — five boards per pair is five boards' work for one
// screen.
//
// The words are the report's: `modes` arrives with its own labels and the status
// key each dot is filled from.

export interface PairMode {
	/** The key the domain emits for this mode (`signature`, `a11y`, …). */
	key: string;
	label: React.ReactNode;
	/** The hover text: what this mode compares. */
	what?: string;
	/** A key of the nearest zone's status map: the dot beside the label. */
	status?: string;
}

export interface PairModesProps {
	modes: readonly PairMode[];
	mode: string;
	onMode: (key: string) => void;
	/** The corridor widths offered, narrowest first. */
	gutters: readonly number[];
	gutter: number;
	onGutter: (lanes: number) => void;
	/** Whether every collapse is open; `null` when the mode has no folds. */
	revealed: boolean;
	onReveal: (revealed: boolean) => void;
}

/**
 * The row above the board: one button per mode, the fold switch and the corridor
 * width. It draws only the state it is given — the page owns mode and reveal.
 */
export const PairModes = ({ modes, mode, onMode, gutters, gutter, onGutter, revealed, onReveal }: PairModesProps) => {
	const tabs: React.ReactNode[] = [];
	for (const entry of modes) {
		tabs.push(
			<Mode
				key={entry.key}
				type="button"
				title={entry.what}
				$on={entry.key === mode}
				$status={entry.status}
				aria-pressed={entry.key === mode}
				onClick={() => onMode(entry.key)}
			>
				{entry.status === undefined ? null : <Dot $status={entry.status} />}
				{entry.label}
			</Mode>,
		);
	}

	const chips: React.ReactNode[] = [];
	for (const lanes of gutters) {
		chips.push(
			<GutterChip
				key={lanes}
				type="button"
				$on={lanes === gutter}
				title={`${String(GUTTERS[lanes as keyof typeof GUTTERS])}px`}
				onClick={() => onGutter(lanes)}
			>
				{lanes}
			</GutterChip>,
		);
	}

	return (
		<Bar>
			{tabs}
			<GutterChip
				type="button"
				$on={!revealed}
				title="show every line, folded or not"
				onClick={() => onReveal(!revealed)}
			>
				{revealed ? "show all" : "only blocks"}
			</GutterChip>
			<NoteRight>gutter:</NoteRight>
			{chips}
		</Bar>
	);
};
