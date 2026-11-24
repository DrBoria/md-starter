import React from "react";

import { Badge } from "./ui";
import { Panel, PanelHead, Subtle, Title } from "./ui.styles";
import {
	Bar,
	Chip,
	ChipRow,
	Fill,
	FixMark,
	Track,
	Why,
	WhyLine,
} from "./DecisionPanel.styles";

// The decision-maker's answer, drawn.
//
// The verdict is one number, and a number alone is not arguable. So every pair
// carries the four groups that produced it: the score each group gave, the
// weight it was given, its SHARE of the final number, and the raw evidence the
// matcher used (shared subtrees, parameter roles, branch kinds…). Under the bars
// the same facts are written as sentences — one per signal, one per gate that
// stopped a high score from becoming a duplicate.
//
// Everything here comes from `explain()` on the Node side: the page renders the
// numbers, it never recomputes them. The two formatters are local so this module
// carries no dependency on a report's `utils/format`.

/** Format a 0..1 confidence to two decimals (`—` when not finite). */
const conf = (value: number): string =>
	Number.isFinite(value) ? value.toFixed(2) : "—";

/** Format a 0..1 share as a whole percent (`—` when not finite). */
const pct = (value: number): string =>
	Number.isFinite(value) ? `${Math.round(value * 100)}%` : "—";

/** One piece of raw evidence shown as a chip under a signal row. */
export interface SignalEvidence {
	key: string;
	label: React.ReactNode;
	value: React.ReactNode;
}

/** One scoring group: its score, weight, contribution and evidence. */
export interface DecisionSignal {
	key: string;
	label: React.ReactNode;
	short?: React.ReactNode;
	color?: string;
	what?: string;
	score: number;
	weight: number;
	contribution: number;
	applied?: boolean;
	evidence?: SignalEvidence[];
}

/** One sentence explaining the verdict; `tone` marks a veto or disagreement. */
export interface DecisionWhy {
	text: React.ReactNode;
	tone?: string;
}

/** The verdict payload produced by the report's `explain()`. */
export interface Decision {
	confidence: number;
	thresholds: { duplicate: number; similar: number };
	signals?: DecisionSignal[];
	why?: DecisionWhy[];
}

/** The suggested fix for a duplicate. */
export interface DecisionFix {
	text: React.ReactNode;
}

export interface SignalPillsProps {
	decision?: Decision | null;
}

/** The compact list of signal pills used where a full panel is too tall. */
export const SignalPills = ({ decision }: SignalPillsProps) => (
	<>
		{(decision?.signals ?? []).map((signal) => (
			<Badge
				key={signal.key}
				color={signal.color}
				nowrap
				title={`${String(signal.label)} ${conf(signal.score)} · ${pct(signal.weight)} weight · ${pct(signal.contribution)} of the verdict`}
			>
				{signal.short} {conf(signal.score)}
			</Badge>
		))}
	</>
);

export interface DecisionPanelProps {
	decision?: Decision | null;
	fix?: DecisionFix | null;
	title?: string;
	accent?: string;
}

/** The verdict panel: every signal's score/weight/share, its evidence and why. */
export const DecisionPanel = ({
	decision,
	fix,
	title = "Why this verdict",
	accent,
}: DecisionPanelProps) => {
	if (!decision) return null;

	return (
		<Panel $accent={accent}>
			<PanelHead>
				<Title>{title}</Title>
				<Badge color={accent} nowrap>
					confidence {conf(decision.confidence)} ({pct(decision.confidence)})
				</Badge>
				<Subtle>
					duplicate ≥ {conf(decision.thresholds.duplicate)} · similar ≥{" "}
					{conf(decision.thresholds.similar)}
				</Subtle>
			</PanelHead>
			{(decision.signals ?? []).map((signal) => (
				<div key={signal.key}>
					<Bar title={signal.what}>
						<span style={{ color: signal.color, fontWeight: 600 }}>
							{signal.label}
						</span>
						<Track>
							<Fill
								$score={signal.score}
								$color={signal.color}
								$applied={signal.applied}
							/>
						</Track>
						<Subtle>
							{conf(signal.score)} · w {pct(signal.weight)} ·{" "}
							{pct(signal.contribution)}
						</Subtle>
					</Bar>
					{signal.evidence?.length ? (
						<ChipRow>
							{signal.evidence.map((chip) => (
								<Chip key={chip.key} title={chip.key}>
									{chip.label}: {chip.value}
								</Chip>
							))}
						</ChipRow>
					) : null}
				</div>
			))}
			<Why>
				{(decision.why ?? []).map((line, index) => (
					<WhyLine key={index} $tone={line.tone}>
						{line.text}
					</WhyLine>
				))}
			</Why>
			{fix ? (
				<div style={{ marginTop: 12, fontSize: 13 }}>
					<FixMark>Fix.</FixMark> {fix.text}
				</div>
			) : null}
		</Panel>
	);
};
