import { SubtleText } from "@md-code/components/subtle-text";
import { FolderStructure } from "@md-code/sections/default/data-display/FolderStructure/index.js";
import { ActionNote } from "@md-code/sections/default/report/Action/index.js";
import { HeadLine, Message, OpenLink } from "@md-code/sections/default/report/Detail/index.js";
import { Chip } from "@md-code/components/chip";
import { fixed, location } from "@md-code/utils/format";
import React from "react";
import { ThemeProvider, useTheme } from "styled-components";

import { ScorePanel } from "@md-code/components/score-panel";
import { RowConf, RowLoc } from "./styles.js";
import { reportPanelTheme } from "@md/styles/themes";
import { PairPane } from "@md-code/sections/default/report/PairBrowser/pane/index.js";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import { scorePanelOf } from "@md-code/sections/default/report/model/score.js";
import type { ReportFinding, ReportPair } from "@md-code/sections/default/report/model/types.js";
import type { ReportScreenProps } from "@md-code/sections/default/report/model/screen.js";

// The report BY FOLDER — a thin wrapper around `@md-code/sections/folder-structure`.
//
// Everything this screen used to own (the two-pane layout, the filter, the
// collapsible tree, the bounded findings list, the detail panel frame) is the
// section's now. What stays here is the REPORT's vocabulary:
//
//   * the counts — which kinds the tree badges, and which status key paints each;
//   * one finding row (its names, its confidence, its `path:line`);
//   * the detail body — this report's diff preview / decision strip;
//   * the router — `buildHref` and the pair deep link.
//
// The section draws the panels; the zone theme is installed once, above it.

/** The count kinds the tree shows, in order, and the status key each is painted with. */
const COUNT_KINDS = [
	{ key: "duplicate", label: "dup", tone: "danger" },
	{ key: "similar", label: "sim", tone: "warn" },
	{ key: "part", label: "part", tone: "coral" },
	{ key: "trash", label: "trash", tone: "mute" },
];

/** The folder screen's props: the report-screen contract, nothing of its own. */
export type FolderBrowserProps = ReportScreenProps;

/**
 * The report organised by folder: the shared tree section plus this report's own
 * rows — names, confidence, `path:line`, the pair diff and the decision strip.
 *
 * The section owns the two panes and the filter; the report only says which
 * kinds to badge, which status key paints a finding's stripe and what the detail
 * body looks like.
 */
export const FolderBrowser = ({
	data,
	params,
	statusOf,
	modes,
	engine,
	snapshotDeps,
	cliNote,
	defaultMode,
	signatureNote,
	percentOf,
}: FolderBrowserProps) => {
	const theme = useTheme();
	const inkOf = (key: string | undefined): string | undefined =>
		key ? (theme.colors.status?.[key]?.content ?? theme.colors.highlighted) : undefined;

	const findingsById = new Map(data.findings.map((finding) => [finding.id, finding]));
	const pairsByFinding = new Map<string, ReportPair>(data.pairs.map((pair) => [pair.findingId, pair]));

	const row = (value: unknown): React.ReactNode => {
		const finding = value as ReportFinding;

		return (
			<>
				<strong>{finding.left?.name ?? "—"}</strong> {finding.right?.name ? `→ ${finding.right.name}` : ""}{" "}
				<RowConf>{fixed(finding.confidence ?? Number.NaN)}</RowConf>
				<RowLoc>{location(finding.left)}</RowLoc>
			</>
		);
	};

	const detail = (value: unknown): React.ReactNode => {
		const finding = value as ReportFinding;
		const pair = pairsByFinding.get(finding.id);
		const score = scorePanelOf(finding, statusOf);

		return (
			<>
				<HeadLine>
					{finding.left?.name ?? "—"}
					{finding.right?.name ? <SubtleText> vs {finding.right.name}</SubtleText> : null}{" "}
					{finding.label ? <Chip $status={statusOf(finding.kind ?? "")}>{finding.label}</Chip> : null}{" "}
					<Chip $nowrap $status={statusOf("accent")}>
						{fixed(finding.confidence ?? Number.NaN)}
					</Chip>{" "}
					<OpenLink href={buildHref("pair", { id: finding.id })}>open pair →</OpenLink>
				</HeadLine>
				<Message>{finding.message}</Message>
				{pair ? (
					<PairPane
						pair={pair}
						decision={finding.decision}
						modes={modes}
						engine={engine}
						snapshotDeps={snapshotDeps}
						cliNote={cliNote}
				defaultMode={defaultMode}
				signatureNote={signatureNote}
				percentOf={percentOf}
					/>
				) : score ? (
					<ThemeProvider theme={reportPanelTheme}>
						<ScorePanel {...score} />
					</ThemeProvider>
				) : null}
				{finding.fix ? <ActionNote text={finding.fix.text} /> : null}
			</>
		);
	};

	return (
		<FolderStructure
			root={data.folders as never}
			findingsById={findingsById}
			selectedFolder={params.folder}
			selectedFinding={params.id}
			countKinds={COUNT_KINDS}
			hrefForFolder={(path) => buildHref("folders", { folder: path })}
			hrefForFinding={(folder, id) => buildHref("folders", { folder, id })}
			accentOf={(value) => inkOf(statusOf((value as ReportFinding).kind ?? ""))}
			renderFinding={(value) => row(value)}
			renderDetail={(value) => detail(value)}
		/>
	);
};
