import { Empty } from "@md-code/components/empty";
import { Input } from "@md-code/components/input";
import { Pager } from "@md-code/components/pager";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import React, { useEffect, useMemo, useState } from "react";

import { FindingsRow } from "./row.js";
import { FindingsToolbar } from "./toolbar.js";
import { Note, TableCell, TableHead, TableScroll } from "./styles.js";
import { PAGE_SIZE, sortFindings } from "@md-code/sections/default/report/model/table.js";
import { passesFilters } from "@md-code/sections/default/report/model/filters.js";
import type { ReportData, ReportSignal } from "@md-code/sections/default/report/model/types.js";

// Every finding, flat — the one screen where a reader narrows thousands of rows
// down to the handful worth opening.
//
// Three independent dials, because "show me the duplicates" is not the question
// people actually ask: KIND (what the run concluded), SIGNAL (how strongly a
// comparison group agreed) and TEXT (name, path or a word from the sentence),
// plus an order so the best evidence is the first thing on screen.
//
// The view owns no vocabulary: the kinds it offers, the wording of its local
// column and the status key every tone comes from are the report's, passed in.
// The screen holds the filter state and the page; a row and the filter block are
// components of their own (`row.tsx`, `toolbar.tsx`).

export interface FindingsTableProps {
	data: ReportData;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The kinds the filter offers, in reading order. */
	kinds: readonly string[];
	/** How this report names the local side of a comparison ("Local util"). */
	localLabel?: string;
	/** The sentence beside the title: counts and a hint. */
	note?: React.ReactNode;
	/** True when the run also emits cluster rows (a representative, weakest link). */
	clusters?: boolean;
}

/** Every finding in one filterable, sortable table — kind, names, signals, link. */
export const FindingsTable = ({
	data,
	statusOf,
	kinds,
	localLabel = "Local",
	note,
	clusters = false,
}: FindingsTableProps) => {
	const [kind, setKind] = useState("all");
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState<string>("confidence-desc");
	// One threshold per comparison group: 0 means "do not filter on this group".
	const [floors, setFloors] = useState<Record<string, number>>({});
	const [page, setPage] = useState(0);

	const signals: readonly ReportSignal[] = data.signals ?? [];

	const rows = useMemo(() => {
		const filtered = data.findings.filter((finding) => passesFilters(finding, { kind, query, floors }));

		return sortFindings(filtered, sort);
	}, [data.findings, kind, query, sort, floors]);

	const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
	// A new filter (or order) starts the reader at the top of the new list.
	useEffect(() => {
		setPage(0);
	}, [kind, query, sort, floors]);
	// A narrower filter can strand the reader past the last page: step back in.
	useEffect(() => {
		if (page > pageCount - 1) setPage(pageCount - 1);
	}, [page, pageCount]);
	const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

	const anyFloor = signals.some((signal) => (floors[signal.key] ?? 0) > 0);
	// Whether a reset would change anything — the toolbar shows its button then.
	const dirty = kind !== "all" || query !== "" || anyFloor || sort !== "confidence-desc";
	const reset = (): void => {
		setKind("all");
		setQuery("");
		setSort("confidence-desc");
		setFloors({});
		setPage(0);
	};

	const body: React.ReactNode[] = [];
	if (rows.length === 0) body.push(<Empty key="empty">Nothing matches the filter.</Empty>);
	for (const finding of pageRows) {
		body.push(<FindingsRow key={finding.id} finding={finding} statusOf={statusOf} clusters={clusters} />);
	}

	return (
		<Panel heading={`Findings (${rows.length})`} actions={note ? <Note>{note}</Note> : null}>
			<Input value={query} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)} placeholder="Filter by name, path or words…"
				aria-label="Filter by name, path or words…" />
			<FindingsToolbar
				kinds={kinds}
				byKind={data.byKind}
				signals={signals}
				statusOf={statusOf}
				kind={kind}
				onKind={setKind}
				floors={floors}
				onFloors={setFloors}
				sort={sort}
				onSort={setSort}
				dirty={dirty}
				onReset={reset}
			/>
			<TableScroll>
				<TableHead>
					<TableCell>Kind</TableCell>
					<TableCell>{localLabel}</TableCell>
					<TableCell>Canonical / peer</TableCell>
					<TableCell>Confidence</TableCell>
					<TableCell>Signals</TableCell>
					<TableCell>Diff</TableCell>
				</TableHead>
				{body}
			</TableScroll>
			{rows.length > PAGE_SIZE ? <Pager page={page} pageCount={pageCount} onChange={setPage} /> : null}
		</Panel>
	);
};
