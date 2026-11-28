import { Empty } from "@md-code/components/empty";
import { Input } from "@md-code/components/input";
import { Pagination } from "@md-code/components/pagination";
import { SubtleText } from "@md-code/components/subtle-text";
import { Stack } from "@md-code/components/stack";
import { ContentCell } from "@md-code/components/table";
import Table from "@md-code/components/table";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import { passesFilters } from "@md-code/sections/default/report/model/filters.js";
import { PAGE_SIZE, sortFindings } from "@md-code/sections/default/report/model/table.js";
import type { FindingsTableProps } from "@md-code/sections/default/report/model/screen.js";
import type { ReportSignal } from "@md-code/sections/default/report/model/types.js";
import React, { useEffect, useMemo, useState } from "react";

import { FindingsRow } from "./Row/index.js";
import { FindingsToolbar } from "./Toolbar/index.js";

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
// components of their own (`Row/`, `Toolbar/`), and it paints nothing itself.

/**
 * The six columns as one proportional template. The proportions are the baseline
 * screen's own column widths (132 / 315 / 409 / 84 / 283 / 92 px at 1440) taken
 * as shares of the same panel: the kind chips, the two names — the canonical and
 * the peer path are the widest — the confidence, the four signal pills on ONE
 * line, and the way in. Every column may shrink to zero (`minmax(0, …)`), so a
 * long name or path wraps inside its own cell and the panel never widens.
 */
const COLS_TEMPLATE =
	"minmax(0, 6fr) minmax(0, 18fr) minmax(0, 20fr) minmax(0, 5fr) minmax(0, 18fr) minmax(0, 6fr)";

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
	if (rows.length === 0) {
		body.push(
			<ContentCell key="empty" $spanAll>
				<Empty>Nothing matches the filter.</Empty>
			</ContentCell>,
		);
	}
	for (const finding of pageRows) {
		body.push(<FindingsRow key={finding.id} finding={finding} statusOf={statusOf} clusters={clusters} />);
	}

	const headerCols = [
		{ text: "Kind" },
		{ text: localLabel },
		{ text: "Canonical / peer" },
		{ text: "Confidence" },
		{ text: "Signals" },
		{ text: "Diff" },
	];

	return (
		<Panel heading={`Findings (${rows.length})`} actions={note ? <SubtleText>{note}</SubtleText> : null}>
			<Stack>
				<Input
					value={query}
					onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
					placeholder="Filter by name, path or words…"
					aria-label="Filter by name, path or words…"
				/>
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
				<Table colsTemplate={COLS_TEMPLATE} headerCols={headerCols} stickyHeader size="small">
					{body}
				</Table>
				{rows.length > PAGE_SIZE ? (
					<Pagination totalPages={pageCount} currentPage={page + 1} onPageChange={(next) => setPage(next - 1)} />
				) : null}
			</Stack>
		</Panel>
	);
};
