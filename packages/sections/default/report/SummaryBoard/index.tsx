import { Empty } from "@md-code/components/empty";
import { StatGrid } from "@md-code/components/stat-grid";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import { Chip } from "@md-code/components/chip";
import { fixed } from "@md-code/utils/format";
import { ellipsisPath } from "@md-code/utils/text";
import React from "react";
import { useTheme } from "styled-components";

import { AllLink, FaintLine, Grid, Grow, GroupLink, Line, Note, PanelNote, SignalName } from "./styles.js";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import type { ReportData } from "@md-code/sections/default/report/model/types.js";

// What the run found, in one screen: the counts, the shape of the problem (which
// kinds of finding dominate) and the biggest similarity groups. A reader who
// opens only this screen should already know whether to keep reading.
//
// The tiles are the finding kinds, in the order the REPORT reads them: the label
// is plural (a tile counts several findings) but the tone is the shared status
// key of that kind, so the page and the terminal report show one kind in one
// colour.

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
	const theme = useTheme();
	const { meta, groups, byKind } = data;
	const countOf = (kind: string): number => byKind.find((entry) => entry.value === kind)?.count ?? 0;
	const inkOf = (key: string): string => theme.colors.status?.[key]?.content ?? theme.colors.highlighted;

	const tileLines: React.ReactNode[] = [];
	for (const tile of tiles) {
		tileLines.push(
			<Line key={tile.key}>
				<Chip $nowrap $status={statusOf(tile.key)}>
					{tile.label}
				</Chip>
				<Grow />
				<strong>{countOf(tile.key)}</strong>
			</Line>,
		);
	}

	const groupLines: React.ReactNode[] = [];
	for (const group of groups.slice(0, top)) {
		groupLines.push(
			<Line key={group.id}>
				<Grow>
					<GroupLink href={buildHref("groups", { group: group.id })}>{group.name}</GroupLink>
					<FaintLine>{group.canonical?.path ? ellipsisPath(group.canonical.path, 2) : `${group.kind} group`}</FaintLine>
				</Grow>
				<Chip $nowrap>
					{group.count} {memberWord}
				</Chip>
				<Chip $nowrap $status={statusOf("accent")}>
					{fixed(group.maxConfidence ?? Number.NaN)}
				</Chip>
			</Line>,
		);
	}

	const signalLines: React.ReactNode[] = [];
	for (const signal of data.signals ?? []) {
		const weight = data.decisions?.weights?.[signal.key];

		signalLines.push(
			<Line key={signal.key}>
				<SignalName style={{ color: inkOf(statusOf(signal.key) ?? signal.key) }}>{signal.label}</SignalName>
				<Grow $dim>{signal.what}</Grow>
				<Chip $nowrap>{weight != null ? `${Math.round(weight * 100)}%` : "—"}</Chip>
			</Line>,
		);
	}

	return (
		<>
			<StatGrid>{stats}</StatGrid>
			<Grid>
				<Panel heading="What the run concluded" actions={<PanelNote>{meta.repoName}</PanelNote>}>
					{tileLines}
					{note ? <Note>{note}</Note> : null}
				</Panel>
				<Panel
					heading="Biggest similarity groups"
					actions={<AllLink href={buildHref("groups")}>all groups →</AllLink>}
				>
					{groupLines.length === 0 ? <Empty>No groups — nothing matched anything.</Empty> : groupLines}
				</Panel>
				<Panel heading="How the verdict is computed" actions={<PanelNote>weights × group scores, normalized</PanelNote>}>
					{signalLines}
					{thresholds ? <Note>{thresholds}</Note> : null}
				</Panel>
			</Grid>
		</>
	);
};
