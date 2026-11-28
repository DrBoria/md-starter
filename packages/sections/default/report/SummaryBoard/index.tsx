import { Chip } from "@md-code/components/chip";
import { Column } from "@md-code/components/containers";
import { Empty } from "@md-code/components/empty";
import { Row } from "@md-code/components/row";
import { Separator } from "@md-code/components/separator";
import { Stack } from "@md-code/components/stack";
import { StatGrid } from "@md-code/components/stat-grid";
import { StatusText } from "@md-code/components/status-text";
import { SubtleText } from "@md-code/components/subtle-text";
import { TextLink } from "@md-code/components/text-link";
import { PlainText } from "@md-code/components/typography";
import { fixed } from "@md-code/utils/format";
import { ellipsisPath } from "@md-code/utils/text";
import React from "react";

import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import type { ReportData } from "@md-code/sections/default/report/model/types.js";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import { Prose } from "@md-code/sections/default/report/Prose/index.js";

import { Grid, NoteBlock, SignalGrid, SignalRuleSlot } from "./styles.js";

// What the run found, in one screen: the counts, the shape of the problem (which
// kinds of finding dominate) and the biggest similarity groups. A reader who
// opens only this screen should already know whether to keep reading.
//
// The tiles are the finding kinds, in the order the REPORT reads them: the label
// is plural (a tile counts several findings) but the tone is the shared status
// key of that kind, so the page and the terminal report show one kind in one
// colour.
//
// Everything here is an atom: the rows are `Row`s of a `Chip` and a number, the
// rules between them are `Separator`s, and a name the page colours by meaning is
// a `StatusText`. The only styled block is the column grid. A kind tile has no
// row of its own to draw — a `Stack` fills the width between the chip and the
// count (no `style` prop, no paint).

export interface SummaryBoardProps {
	data: ReportData;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The counters across the top, in this report's own order. */
	stats: React.ReactNode;
	/** The kind tiles of the first panel, in reading order. */
	tiles: readonly { key: string; label: string }[];
	/** The paragraph under the tiles: what was compared, and against what. */
	note?: React.ReactNode;
	/** The paragraph under the verdict panel: how the threshold is read. */
	thresholds?: React.ReactNode;
	/** How many groups the middle panel lists (default 8). */
	top?: number;
	/** How this report counts the things inside a group ("util(s)"). */
	memberWord?: string;
}

/** A rule between the rows of a panel — never after the last one. */
const withRules = (rows: React.ReactNode[]): React.ReactNode[] =>
	rows.flatMap((row, index) => (index === rows.length - 1 ? [row] : [row, <Separator key={index} $dashed $status="edge" />]));

/**
 * The report's opening screen: counters, the kind breakdown, the biggest
 * similarity groups and how the verdict is computed.
 *
 * The layout is the section's; the counters, the kind tiles and both explanatory
 * paragraphs are the report's, because they name its own vocabulary (which
 * counters exist, what "compared" means here, which thresholds apply).
 */
export const SummaryBoard = ({
	data,
	statusOf,
	stats,
	tiles,
	note,
	thresholds,
	top = 8,
	memberWord = "item(s)",
}: SummaryBoardProps) => {
	const { meta, groups, byKind } = data;
	const countOf = (kind: string): number => byKind.find((entry) => entry.value === kind)?.count ?? 0;
	const listed = groups.slice(0, top);

	const tileRows: React.ReactNode[] = [];
	for (const tile of tiles) {
		tileRows.push(
			<Row key={tile.key}>
				<Chip $nowrap $status={statusOf(tile.key)}>
					{tile.label}
				</Chip>
				<Stack $grow />
				<strong>{countOf(tile.key)}</strong>
			</Row>,
		);
	}

	const groupRows: React.ReactNode[] = [];
	for (const group of listed) {
		groupRows.push(
			<Row key={group.id}>
				<Stack $grow>
					<Column>
						<TextLink href={buildHref("groups", { group: group.id })} $status="accent" $underline={false}>
							{group.name}
						</TextLink>
						<SubtleText>
							{group.canonical?.path ? ellipsisPath(group.canonical.path, 2) : `${group.kind} group`}
						</SubtleText>
					</Column>
				</Stack>
				<Chip $nowrap>
					{group.count} {memberWord}
				</Chip>
				<Chip $nowrap $status={statusOf("accent")}>
					{fixed(group.maxConfidence ?? Number.NaN)}
				</Chip>
			</Row>,
		);
	}

	const signalCells: React.ReactNode[] = [];
	const signals = data.signals ?? [];
	for (const [index, signal] of signals.entries()) {
		const weight = data.decisions?.weights?.[signal.key];

		signalCells.push(
			<StatusText key={`${signal.key}-name`} $status={statusOf(signal.key) ?? signal.key}>
				{signal.label}
			</StatusText>,
			<SubtleText key={`${signal.key}-what`}>{signal.what}</SubtleText>,
			<Chip key={`${signal.key}-weight`} $nowrap>
				{weight != null ? `${Math.round(weight * 100)}%` : "—"}
			</Chip>,
		);
		// A rule closes a line, never the last one: one grid item across all three columns.
		if (index < signals.length - 1) {
			signalCells.push(
				<SignalRuleSlot key={`${signal.key}-rule`}>
					<Separator $dashed $status="edge" />
				</SignalRuleSlot>
			);
		}
	}

	return (
		<Stack>
			<StatGrid>{stats}</StatGrid>
			<Grid>
				<Panel heading="What the run concluded" actions={<SubtleText>{meta.repoName}</SubtleText>}>
					{withRules(tileRows)}
					{note ? (
						<NoteBlock>
							<Prose>
								<PlainText $tone="dim">{note}</PlainText>
							</Prose>
						</NoteBlock>
					) : null}
				</Panel>
				<Panel
					heading="Biggest similarity groups"
					actions={
						<TextLink href={buildHref("groups")} $status="accent" $underline={false}>
							all groups →
						</TextLink>
					}
				>
					{groupRows.length === 0 ? <Empty>No groups — nothing matched anything.</Empty> : withRules(groupRows)}
				</Panel>
				<Panel heading="How the verdict is computed" actions={<SubtleText>weights × group scores, normalized</SubtleText>}>
					{signals.length === 0 ? (
						<Empty>No signals — this report weighs nothing.</Empty>
					) : (
						<SignalGrid>{signalCells}</SignalGrid>
					)}
					{thresholds ? (
						<NoteBlock>
							<Prose>
								<PlainText $tone="dim">{thresholds}</PlainText>
							</Prose>
						</NoteBlock>
					) : null}
				</Panel>
			</Grid>
		</Stack>
	);
};
