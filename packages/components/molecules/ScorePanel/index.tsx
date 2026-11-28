import { Chip } from "@md-code/components/chip";
import { SubtleText } from "@md-code/components/subtle-text";
import { Surface } from "@md-code/components/surface";
import React from "react";

import {
	ActionBlock,
	ActionMark,
	Fact,
	FactRow,
	Fill,
	Note,
	NoteList,
	PartLabel,
	PartRow,
	Track,
} from "./styles";

/** Two decimals for a 0..1 value (`—` when the number is not finite). */
const score = (value: number): string => (Number.isFinite(value) ? value.toFixed(2) : "—");

/** A 0..1 share as a whole percent (`—` when the number is not finite). */
const share = (value: number): string => (Number.isFinite(value) ? `${Math.round(value * 100)}%` : "—");

/** One fact behind a part's score, drawn as a chip under its row. */
export interface ScoreFact {
	/** Stable key of the fact (also the hover text). */
	key: string;
	label: React.ReactNode;
	value: React.ReactNode;
}

/** One part of the score: its own value, the weight it carries and its share. */
export interface ScorePart {
	/** Stable key of the part. */
	key: string;
	label: React.ReactNode;
	/** A key of the zone's `colors.status` map painting the row. */
	status?: string;
	/** The compact name a pill shows (`sig`, `struct`); `label` when absent. */
	short?: React.ReactNode;
	/** What the part measures — the row's hover text. */
	note?: string;
	score: number;
	weight: number;
	contribution: number;
	/** Whether a gate let this score through. */
	applied?: boolean;
	facts?: readonly ScoreFact[];
}

/** One sentence that explains the score; `status` marks a rejected reason. */
export interface ScoreNote {
	text: React.ReactNode;
	status?: string;
}

/** What to do about the score: an optional leading mark and one sentence. */
export interface ScoreAction {
	/** The mark the sentence opens with (`Fix.`, a warning sign); the caller words it. */
	mark?: React.ReactNode;
	text: React.ReactNode;
}

export interface ScorePanelProps {
	/** The panel's heading; the caller words its own title. */
	heading?: string;
	/** A key of the zone's `colors.status` map painting the panel's stripe. */
	status?: string;
	/** The final 0..1 value the parts add up to. */
	value: number;
	/** The thresholds the value is read against, printed as `label ≥ value`. */
	thresholds?: readonly { label: React.ReactNode; value: number }[];
	parts?: readonly ScorePart[];
	notes?: readonly ScoreNote[];
	/** The value's caption inside the chip: what the number is a reading of. */
	valueLabel?: React.ReactNode;
	action?: ScoreAction | null;
}

/**
 * A computed score, drawn: one row per part with the score it gave, the weight
 * it carries, its share of the final number and the facts behind it, then the
 * sentences that explain the score and what to do about it.
 *
 * Every number arrives already computed (`value`, `score`, `weight`,
 * `contribution`) — the panel formats, it never recomputes — and every colour is
 * a key of the zone's status map, so the same panel works in any zone theme
 * (README §3.4). The fact chips are this panel's own shape, so they live in its
 * `styles.ts` rather than becoming an atom. The words — what the value is a
 * reading of, what the heading says, what the action opens with — are the
 * caller's, so the panel carries no vocabulary of its own.
 */
export const ScorePanel = ({
	heading,
	status,
	value,
	thresholds,
	parts,
	notes,
	valueLabel = "score",
	action,
}: ScorePanelProps) => {
	// The lists are built in loops rather than with `map`: a callback that hands
	// its one argument straight to one element reads to the architecture linter
	// as a component that only renames its child.
	const rows: React.ReactNode[] = [];
	for (const part of parts ?? []) {
		const chips: React.ReactNode[] = [];
		for (const item of part.facts ?? []) {
			chips.push(
				<Fact key={item.key} title={String(item.key)}>
					{item.label}: {item.value}
				</Fact>,
			);
		}

		rows.push(
			<div key={part.key}>
				<PartRow title={part.note}>
					<PartLabel $status={part.status}>{part.label}</PartLabel>
					<Track>
						<Fill $score={part.score} $status={part.status} $applied={part.applied} />
					</Track>
					<SubtleText>
						{score(part.score)} · w {share(part.weight)} · {share(part.contribution)}
					</SubtleText>
				</PartRow>
				{chips.length ? <FactRow>{chips}</FactRow> : null}
			</div>,
		);
	}

	const lines: React.ReactNode[] = [];
	for (const line of notes ?? []) {
		lines.push(
			<Note key={String(line.text)} $status={line.status}>
				{line.text}
			</Note>,
		);
	}

	const thresholdLine = (thresholds ?? [])
		.map((threshold) => `${String(threshold.label)} ≥ ${score(threshold.value)}`)
		.join(" · ");

	return (
		<Surface
			$status={status}
			heading={heading}
			actions={
				<>
					<Chip $status={status} $nowrap>
						{valueLabel} {score(value)} ({share(value)})
					</Chip>
					{thresholdLine ? <SubtleText>{thresholdLine}</SubtleText> : null}
				</>
			}
		>
			{rows}
			{lines.length ? <NoteList>{lines}</NoteList> : null}
			{action ? (
				<ActionBlock>
					{action.mark == null ? null : <ActionMark>{action.mark}</ActionMark>}
					{action.mark == null ? null : " "}
					{action.text}
				</ActionBlock>
			) : null}
		</Surface>
	);
};
