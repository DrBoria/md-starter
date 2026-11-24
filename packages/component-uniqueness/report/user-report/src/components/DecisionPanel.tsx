import { theme } from "@md-code/report-shared/theme";
import React from "react";
import { Badge } from "./ui";
import { Panel, PanelHead, Subtle, Title } from "./ui.styles";
import { Bar, Track, Fill, ChipRow, Chip, Why, WhyLine } from "./DecisionPanel.styles";
import { conf, pct } from "../utils/format";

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
// numbers, it never recomputes them.

/** The compact list of signal pills used where a full panel is too tall. */
export const SignalPills = ({ decision }) => (
	<>
		{(decision?.signals ?? []).map((signal) => (
			<Badge key={signal.key} color={signal.color} nowrap title={`${signal.label} ${conf(signal.score)} · ${pct(signal.weight)} weight · ${pct(signal.contribution)} of the verdict`}>
				{signal.short} {conf(signal.score)}
			</Badge>
		))}
	</>
);

/** The verdict panel: every signal's score/weight/share, its evidence and why. */
export const DecisionPanel = ({ decision, fix, title = "Why this verdict", accent }) => {
	if (!decision) return null;

	return (
		<Panel $accent={accent}>
			<PanelHead>
				<Title>{title}</Title>
				<Badge color={accent} nowrap>
					confidence {conf(decision.confidence)} ({pct(decision.confidence)})
				</Badge>
				<Subtle>
					duplicate ≥ {conf(decision.thresholds.duplicate)} · similar ≥ {conf(decision.thresholds.similar)}
				</Subtle>
			</PanelHead>
			{(decision.signals ?? []).map((signal) => (
				<div key={signal.key}>
					<Bar title={signal.what}>
						<span style={{ color: signal.color, fontWeight: 600 }}>{signal.label}</span>
						<Track>
							<Fill $score={signal.score} $color={signal.color} $applied={signal.applied} />
						</Track>
						<Subtle>
							{conf(signal.score)} · w {pct(signal.weight)} · {pct(signal.contribution)}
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
					<strong style={{ color: theme.color.ok }}>Fix.</strong> {fix.text}
				</div>
			) : null}
		</Panel>
	);
};
