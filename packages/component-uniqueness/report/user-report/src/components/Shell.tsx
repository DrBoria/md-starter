import React from "react";
import { buildHref } from "@md-code/component-uniqueness/report/user-report/src/utils/router.js";
import { Badge, Frame, Head, Legend, Repo, Swatch, TabLink, Tabs } from "@md-code/components/report-ui";
import { dateOf } from "@md-code/component-uniqueness/report/user-report/src/utils/format.js";
import { NAV } from "@md-code/component-uniqueness/report/user-report/src/navigation.js";
import { theme, MARK_COLOR } from "@md-code/report-shared/theme";

// The frame: where the run came from, what it found, and the legend that gives
// every colour on the page a meaning. The legend reads the signal list out of the
// payload — the same list the report used — so a colour cannot be explained two
// different ways.

/** The page frame: header, tab strip, the routed content and the colour legend. */
export const Shell = ({ data, tab, children }) => {
	const { meta, stats, signals } = data;

	return (
		<Frame>
			<Head>
				<Repo>{meta.repoName}</Repo>
				<Badge color={theme.color.accent}>
					{meta.tool}@{meta.version}
				</Badge>
				<span style={{ color: theme.color.textDim, fontSize: 12 }}>
					{meta.filesScanned} file(s) scanned · {meta.appCount} app / {meta.canonCount} canonical component(s) ·
					generated {dateOf(meta.generatedAt)}
				</span>
			</Head>
			<Tabs>
				{NAV.map(([key, label]) => (
					<TabLink key={key} href={buildHref(key)} $active={tab === key || (tab === "pair" && key === "findings")}>
						{label}
					</TabLink>
				))}
			</Tabs>
			{children}
			<Legend>
				<span>
					<strong style={{ color: theme.color.textDim }}>{stats.findings}</strong> finding(s) · {stats.pairs} diff(s) ·{" "}
					{stats.groups} group(s)
				</span>
				<span style={{ color: theme.color.textDim }}>In the diff gutter, per group:</span>
				<span>
					<Swatch $color={MARK_COLOR.same} /> this group sees the two rows as the same
				</span>
				<span>
					<Swatch $color={MARK_COLOR.diff} /> this group sees them as different
				</span>
				{(signals ?? []).map((signal) => (
					<span key={signal.key} title={signal.what}>
						<Swatch $color={signal.color} />
						{signal.label}
					</span>
				))}
			</Legend>
		</Frame>
	);
};
