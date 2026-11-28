import { percent } from "@md-code/utils/format";
import React from "react";

import { Dot, LegendLine, LegendRow, NoteRight } from "@md-code/sections/default/report/PairBrowser/styles.js";
import type { ReportPairNames } from "@md-code/sections/default/report/model/lanes/types.js";
import type { ReportPair } from "@md-code/sections/default/report/model/types.js";

// ── WHAT THE BOARD'S TONES MEAN ─────────────────────────────────────────────
//
// Four fixed lines — a correspondence, a one-sided member, an outline inside a
// lane, silence — plus the two facts only this pair carries: the names the two
// sides declare in common, and the score the open mode gave them.
//
// The words are the board's own semantics, so they live beside the board; the
// numbers arrive from the payload and are never recomputed here.

/** A line a report adds to the legend, with the tooltip that explains it. */
export interface PairNote {
	title: string;
	body: React.ReactNode;
}

/** The line a signature pair adds when its analysis names the sites on both sides. */
const evidenceOf = (names: ReportPairNames, words: readonly string[]): React.ReactNode => (
	<LegendLine $ink title="names both sides declare">
		names {percent(names.score ?? Number.NaN, { sign: true })}
		{words.length > 0 ? ` (${words.join(" + ")})` : ""} · {names.common?.length ?? 0} declared by both
	</LegendLine>
);

/** The report's own legend line, wrapped like every other one. */
const noteLineOf = (note: PairNote): React.ReactNode => <LegendLine title={note.title}>{note.body}</LegendLine>;

/** The score of a mode as the decision maker recorded it, as a percent. */
const scoreOf = (value: number, format: (score: number) => string): string => format(value);

/** The default: a score rounds to one decimal only at the very top. */
const capped = (value: number): string => percent(value, { cap: 99.9, decimalsFrom: 99 });

export interface PairLegendProps {
	/** The pair the board draws; its signature analysis holds the shared names. */
	pair?: ReportPair;
	/** The open mode's key. */
	mode: string;
	/** What the open mode is called, when it scored. */
	label?: React.ReactNode;
	/** The score the decision gave this mode, 0..1. */
	score?: number;
	/** The weight the score was given, 0..1. */
	weight?: number;
	/**
	 * The report's own signature-evidence line, when its signature group compares
	 * something other than the names of the sites above. Absent, the line is the
	 * one the shared analysis shape describes.
	 */
	note?: PairNote | null;
	/**
	 * How this report writes a 0..1 score as a percent — the number alone, the
	 * sign is added here. Absent, a score rounds to one decimal only at the very
	 * top: a 99.96 % pair reads 99.9 %, never 100 %, so "100 %" stays free for a
	 * pair that is equal by construction.
	 */
	percentOf?: (value: number) => string;
}

/**
 * The legend above the column head: what red, green, outline and silence mean,
 * then the shared names of a signature pair and the open mode's own arithmetic.
 */
export const PairLegend = ({ pair, mode, label, score, weight, note, percentOf: format = capped }: PairLegendProps) => {
	const names = mode === "signature" ? (pair?.analysis?.signature?.names ?? null) : null;
	const words = names?.words?.common ?? [];
	const evidence =
		mode !== "signature"
			? null
			: note != null
				? noteLineOf(note)
				: names === null
					? null
					: evidenceOf(names, words);

	return (
		<LegendRow>
			<LegendLine>
				<Dot $status="same" /> red = correspondence · no % = 100% duplicate · with % = a partial duplicate at that
				percent
			</LegendLine>
			<LegendLine>
				<Dot $status="differs" /> green = a member on one side only (100% unique) — same arc into an empty line
			</LegendLine>
			<LegendLine>outline = difference within a lane (same hue, outlined)</LegendLine>
			<LegendLine>no ribbon = nothing compared here</LegendLine>
			{evidence}
			{score === undefined || weight === undefined ? null : (
				<NoteRight>
					{label} {scoreOf(score, format)}% × {weight.toFixed(2)} = {(score * weight).toFixed(2)}
				</NoteRight>
			)}
		</LegendRow>
	);
};
