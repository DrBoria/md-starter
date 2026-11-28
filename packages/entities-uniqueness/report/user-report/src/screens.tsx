import {
	FindingsTable,
	FolderBrowser,
	GroupBrowser,
	PairBrowser,
	SummaryBoard,
	buildHref,
	type ReportData,
} from "@md-code/sections/report";
import { KIND_LIST } from "@md-code/entities-uniqueness/constants.js";
import { KIND_TILES } from "@md-code/entities-uniqueness/report/errorTypes/vocabulary/labels.js";
import React from "react";

import { CLI_NOTE, defaultMode, engine, percentOf, signatureNote } from "./engines";
import { MODES, comparedNote, statsOf, statusOf, verdictNote } from "./vocabulary";

export interface ReportScreenProps {
	/** The open tab: `summary`, `folders`, `findings`, `groups` or `pair`. */
	tab: string;
	/** The tab's query parameters: `folder`, `id`, `group`. */
	params: Readonly<Record<string, string>>;
	data: ReportData;
}

/** Which of the six screens the route names, drawn with this report's words. */
export const ReportScreen = ({ tab, params, data }: ReportScreenProps) => {
	switch (tab) {
		case "folders":
			return (
				<FolderBrowser
					data={data}
					params={params}
					statusOf={statusOf}
					modes={MODES}
					engine={engine}
					cliNote={CLI_NOTE}
					defaultMode={defaultMode}
					signatureNote={signatureNote}
					percentOf={percentOf}
				/>
			);
		case "findings":
			return (
				<FindingsTable
					data={data}
					statusOf={statusOf}
					kinds={KIND_LIST}
					localLabel="Local util"
					note={<>of {data.findings.length} · click a row for the diff and the full decision</>}
				/>
			);
		case "groups":
			return (
				<GroupBrowser
					data={data}
					params={params}
					statusOf={statusOf}
					modes={MODES}
					engine={engine}
					cliNote={CLI_NOTE}
					defaultMode={defaultMode}
					signatureNote={signatureNote}
					percentOf={percentOf}
					memberWord="util(s)"
				/>
			);
		case "pair":
			return (
				<PairBrowser
					data={data}
					selected={params.id}
					modes={MODES}
					statusOf={statusOf}
					hrefOf={(id) => buildHref("pair", { id })}
					engine={engine}
					cliNote={CLI_NOTE}
					defaultMode={defaultMode}
					signatureNote={signatureNote}
					percentOf={percentOf}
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
