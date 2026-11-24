import React from "react";
import { ThemeProvider } from "styled-components";
import { FolderStructure } from "@md/sections/folder-structure";
import { reportTheme } from "@md-code/report-shared/report-theme";
import { theme } from "@md-code/report-shared/theme";
import { Badge } from "../components/ui";
import { PanelHead, Subtle, Title } from "../components/ui.styles";
import { DecisionPanel } from "../components/DecisionPanel";
import { Diff } from "../components/pair";
import { buildHref } from "../utils/router";
import { conf, loc } from "../utils/format";

// The report BY FOLDER — a thin wrapper around `@md/sections/folder-structure`.
//
// Everything this screen USED to own (the two-pane layout, the filter, the
// collapsible tree, the bounded findings list, the detail panel frame) is the
// section's now. What stays here is this report's own vocabulary:
//
//   * the data — `data.folders` is already the tree the section wants;
//   * the count badges — which kinds, and which `colors.status` tone paints them;
//   * one finding row (its names, its confidence, its `path:line`);
//   * the detail body — this report's diff preview / decision strip;
//   * the router — `buildHref` and the pair deep link.
//
// The section draws the panels; the report palette is installed once, above it.

/** The count kinds the tree shows, in order, and the tone each is painted with. */
const COUNT_KINDS = [
	{ key: "duplicate", label: "dup", tone: "duplicate" },
	{ key: "similar", label: "sim", tone: "similar" },
	{ key: "part", label: "part", tone: "part" },
	{ key: "trash", label: "trash", tone: "trash" },
];

// One finding row in the open folder's list: what is compared, how sure, where.
const FindingRow = ({ finding }) => (
	<>
		<strong>{finding.left?.name ?? "—"}</strong> {finding.right?.name ? `→ ${finding.right.name}` : ""}{" "}
		<span style={{ opacity: 0.7 }}>{conf(finding.confidence)}</span>
		<div style={{ opacity: 0.6, fontSize: 11.5, fontFamily: "'SFMono-Regular', Menlo, monospace" }}>{loc(finding.left)}</div>
	</>
);

// The focused finding, in full: its head, its verdict sentence, the diff (or the
// decision strip when there is no pair to draw) and the fix.
const FindingDetail = ({ finding, pair, signals }) => (
	<>
		<PanelHead>
			<Title>
				{finding.left?.name ?? "—"}
				{finding.right?.name ? <Subtle> vs {finding.right.name}</Subtle> : null}
			</Title>
			<Badge color={finding.color}>{finding.label}</Badge>
			<Badge color={theme.color.accent} nowrap>
				{conf(finding.confidence)}
			</Badge>
			<a href={buildHref("pair", { id: finding.id })} style={{ fontSize: 12 }}>
				open pair →
			</a>
		</PanelHead>
		<div style={{ fontSize: 13, color: theme.color.textDim, marginBottom: 8 }}>{finding.message}</div>
		{pair ? <Diff pair={pair} decision={finding.decision} signals={signals} /> : <DecisionPanel decision={finding.decision} fix={finding.fix} accent={finding.color} />}
		{finding.fix ? (
			<div style={{ marginTop: 10, fontSize: 13 }}>
				<strong style={{ color: theme.color.ok }}>Fix.</strong> {finding.fix.text}
			</div>
		) : null}
	</>
);

/** The report organised by folder: the section's tree + this report's rows. */
export const FoldersScreen = ({ data, params }) => {
	const findingsById = new Map(data.findings.map((f) => [f.id, f]));
	const pairsByFinding = new Map(data.pairs.map((p) => [p.findingId, p]));

	return (
		<ThemeProvider theme={reportTheme}>
			<FolderStructure
				root={data.folders}
				findingsById={findingsById}
				selectedFolder={params.folder}
				selectedFinding={params.id}
				countKinds={COUNT_KINDS}
				hrefForFolder={(path) => buildHref("folders", { folder: path })}
				hrefForFinding={(folder, id) => buildHref("folders", { folder, id })}
				accentOf={(finding) => finding.color}
				renderFinding={(finding) => <FindingRow finding={finding} />}
				renderDetail={(finding) => <FindingDetail finding={finding} pair={pairsByFinding.get(finding.id)} signals={data.signals} />}
			/>
		</ThemeProvider>
	);
};
