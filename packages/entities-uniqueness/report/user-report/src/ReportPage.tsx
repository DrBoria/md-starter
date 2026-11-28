import { Chip } from "@md-code/components/chip";
import { Meta, ReportShell, Tone, buildHref, type ReportData } from "@md-code/sections/report";
import { dateTime } from "@md-code/utils/date";
import React from "react";

import { NAV } from "./routes";
import { ReportScreen } from "./screens";
import { legendOf } from "./vocabulary";

export interface ReportPageProps {
	/** The open tab, already validated by the router. */
	tab: string;
	/** The tab's query parameters: `folder`, `id`, `group`. */
	params: Readonly<Record<string, string>>;
	data: ReportData;
}

/**
 * The report page: its frame (what ran, which screens, which tones mean what)
 * and the screen the route names.
 *
 * The frame's wording is this report's; the layout, the tab strip and the legend
 * line are the section's. No router here — `App` reads the address bar and hands
 * the route in, so the page itself renders from data alone.
 */
export const ReportPage = ({ tab, params, data }: ReportPageProps) => {
	const { meta, stats } = data;
	const count = meta.entityCount ?? 0;

	const tabs = NAV.map((route) => ({
		key: route.key,
		label: route.label,
		href: buildHref(route.key),
		active: tab === route.key || (tab === "pair" && route.key === "findings"),
	}));

	const lead = (
		<>
			<span>
				<Tone $status="dim">{stats.findings}</Tone> finding(s) · {stats.pairs} diff(s) · {stats.groups} group(s)
			</span>
			<Meta>In the diff gutter, per group:</Meta>
		</>
	);

	return (
		<ReportShell
			subject={meta.repoName}
			caption={
				<>
					<Chip $status="accent">
						{meta.tool}@{meta.version}
					</Chip>
					<Meta>
						{meta.filesScanned} file(s) scanned · {count} {count === 1 ? "entity" : "entities"} · generated{" "}
						{dateTime(meta.generatedAt)}
					</Meta>
				</>
			}
			tabs={tabs}
			legend={legendOf(data)}
			legendLead={lead}
		>
			<ReportScreen tab={tab} params={params} data={data} />
		</ReportShell>
	);
};
