// The route → screen map. One switch, no state: the hash says which screen is
// open and what it focuses, the sections draw it.

import {
	FindingsTable,
	FolderBrowser,
	GroupBrowser,
	PairBrowser,
	SummaryBoard,
	buildHref,
	type ReportData,
} from "@md-code/sections/report";
import { lensesEngine } from "@md-code/sections/report/pair-lenses";
import { KIND_LIST } from "@md-code/utils-uniqueness/constants.js";
import { KIND_TILES } from "@md-code/utils-uniqueness/report/errorTypes/vocabulary/labels.js";
import React from "react";

import { MODES, comparedNote, statsOf, statusOf, verdictNote } from "./vocabulary";

export interface ReportScreenProps {
	/** The tab the address bar names (already validated by the router). */
	tab: string;
	/** The tab's query parameters: `folder`, `id`, `group`. */
	params: Readonly<Record<string, string>>;
	data: ReportData;
}

/** The open tab's screen, with this report's vocabulary installed on it. */
export const ReportScreen = ({ tab, params, data }: ReportScreenProps) => {
	switch (tab) {
		case "folders":
			return <FolderBrowser data={data} params={params} statusOf={statusOf} modes={MODES} engine={lensesEngine} />;
		case "findings":
			return (
				<FindingsTable
					data={data}
					statusOf={statusOf}
					kinds={KIND_LIST}
					localLabel="Local util"
					note={
						<>
							of {data.findings.filter((finding) => !finding.clusterPair).length} · click a row for the diff and the full
							decision
						</>
					}
					clusters
				/>
			);
		case "groups":
			return <GroupBrowser
				data={data}
				params={params}
				statusOf={statusOf}
				memberWord="util(s)"
				modes={MODES}
				engine={lensesEngine}
			/>;
		case "pair":
			return (
				<PairBrowser
					data={data}
					selected={params.id}
					modes={MODES}
					statusOf={statusOf}
					engine={lensesEngine}
					hrefOf={(id) => buildHref("pair", { id })}
				/>
			);
		default:
			return (
				<SummaryBoard
					data={data}
					statusOf={statusOf}
					stats={statsOf(data)}
					tiles={KIND_TILES}
					note={comparedNote(data.meta)}
					thresholds={verdictNote(data)}
					memberWord="util(s)"
				/>
			);
	}
};
