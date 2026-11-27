import { theme } from "@md-code/report-shared/theme";
import React, { useEffect, useMemo, useState } from "react";
import {
	Badge,
	Empty,
	Pagination,
	Panel,
	PanelHead,
	SearchBox,
	SignalPills,
	Subtle,
	Title,
} from "@md-code/components/report-ui";
import {
	Table,
	Grid,
	Head,
	Cell,
	Toolbar,
	Row,
	Chip,
	Label,
	Slider,
	Value,
	Select,
	Reset,
} from "./FindingsScreen.styles";
import { buildHref } from "@md-code/utils-uniqueness/report/user-report/src/utils/router.js";
import { KIND_LIST } from "@md-code/utils-uniqueness/constants.js";
import { chipColorOf, SIGNALS } from "@md-code/utils-uniqueness/report/errorTypes/vocabulary/labels.js";
import { conf, loc } from "@md-code/utils-uniqueness/report/user-report/src/utils/format.js";
import { passesFilters } from "@md-code/report-shared/findings-filter";
import { SORTS, PAGE_SIZE } from "@md-code/report-shared/findings-screen";

// Every finding, flat — the one screen where the reader narrows 3 000 rows down
// to the handful worth opening.
//
// Three independent dials, because "show me the duplicates" is not the question
// people actually ask:
//
//   KIND     what the run concluded (duplicate / similar / partial / …);
//   SIGNAL   how strongly a given comparison group agreed — "AST ≥ 0.9" is
//            "the same expression, whatever the names", which is what a renamed
//            copy looks like and a shape coincidence does not;
//   TEXT     name, path or a word from the sentence.
//
// Plus an order, so the best evidence is the first thing on screen.

// A cluster finding names no left/right place of its own: its representative is the
// first member, and the row shows that real name (never `— vs —`).
const representativeOf = (finding) =>
	finding.left ?? (Array.isArray(finding.members) && finding.members.length > 0 ? finding.members[0] : null);

// The confidence a row prints: a cluster's own number is its WEAKEST link.
const rowConfidence = (finding) => finding.clusterConfidence ?? finding.confidence;
const viewable = (finding) =>
	Boolean(finding.hasPair || finding.pairId || finding.members?.length || finding.left || finding.right);
const diffLabel = (finding) =>
	finding.pairId ? "open cluster pair →" : finding.hasPair ? "open diff →" : "open details →";
/** Every finding in one filterable, sortable table — kind, names, signals, diff link. */
export const FindingsScreen = ({ data }) => {
	const [kind, setKind] = useState("all");
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState("confidence-desc");
	// One threshold per comparison group: 0 means "do not filter on this group".
	const [floors, setFloors] = useState(() => Object.fromEntries(SIGNALS.map((s) => [s.key, 0])));
	const [page, setPage] = useState(0);

	const rows = useMemo(() => {
		const filtered = data.findings.filter((finding) => passesFilters(finding, { kind, query, floors }));

		const byConfidence = (a, b) => (b.confidence ?? 0) - (a.confidence ?? 0);
		const sorted = [...filtered];
		if (sort === "confidence-desc") sorted.sort(byConfidence);
		else if (sort === "confidence-asc") sorted.sort((a, b) => byConfidence(b, a));
		else if (sort === "name")
			sorted.sort((a, b) => String(a.left?.name ?? "").localeCompare(String(b.left?.name ?? "")));
		else if (sort === "path")
			sorted.sort((a, b) => String(a.left?.path ?? "").localeCompare(String(b.left?.path ?? "")) || byConfidence(a, b));
		else if (sort === "kind") sorted.sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || byConfidence(a, b));

		return sorted;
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

	const anyFloor = SIGNALS.some((s) => (floors[s.key] ?? 0) > 0);
	const reset = () => {
		setKind("all");
		setQuery("");
		setSort("confidence-desc");
		setFloors(Object.fromEntries(SIGNALS.map((s) => [s.key, 0])));
		setPage(0);
	};

	return (
		<Panel>
			<PanelHead>
				<Title>Findings ({rows.length})</Title>
				<Subtle>
					of {data.findings.filter((finding) => !finding.clusterPair).length} · click a row for the diff and the full
					decision
				</Subtle>
			</PanelHead>
			<SearchBox value={query} onChange={setQuery} placeholder="Filter by name, path or words…" />
			<Toolbar>
				<Row>
					<Label>kind</Label>
					<Chip $active={kind === "all"} onClick={() => setKind("all")}>
						all
					</Chip>
					{KIND_LIST.map((value) => {
						const count = data.byKind.find((k) => k.value === value)?.count ?? 0;
						if (count === 0 && kind !== value) return null;

						return (
							<Chip key={value} $active={kind === value} $color={chipColorOf(value)} onClick={() => setKind(value)}>
								{value} ({count})
							</Chip>
						);
					})}
				</Row>
				<Row>
					<Label>group ≥</Label>
					{SIGNALS.map((signal) => (
						<React.Fragment key={signal.key}>
							<label htmlFor={`floor-${signal.key}`} style={{ display: "flex", alignItems: "center", gap: 5 }}>
								<Label style={{ minWidth: 0, color: signal.color }}>{signal.short ?? signal.label}</Label>
								<Slider
									id={`floor-${signal.key}`}
									type="range"
									min="0"
									max="1"
									step="0.05"
									value={floors[signal.key] ?? 0}
									$color={signal.color}
									onChange={(event) => setFloors((prev) => ({ ...prev, [signal.key]: Number(event.target.value) }))}
								/>
								<Value $on={(floors[signal.key] ?? 0) > 0} $color={signal.color}>
									{(floors[signal.key] ?? 0).toFixed(2)}
								</Value>
							</label>
						</React.Fragment>
					))}
				</Row>
				<Row>
					<Label>sort</Label>
					<Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="sort findings">
						{SORTS.map(([value, label]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</Select>
					{kind !== "all" || query || anyFloor || sort !== "confidence-desc" ? (
						<Reset onClick={reset}>reset filters</Reset>
					) : null}
				</Row>
			</Toolbar>
			<Table>
				<Head>
					<Cell>Kind</Cell>
					<Cell>Local util</Cell>
					<Cell>Canonical / peer</Cell>
					<Cell>Confidence</Cell>
					<Cell>Signals</Cell>
					<Cell>Diff</Cell>
				</Head>
				{rows.length === 0 ? (
					<Empty>Nothing matches the filter.</Empty>
				) : (
					pageRows.map((finding) => (
						<Grid key={finding.id}>
							<Cell>
								<div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
									{finding.label ? (
										<Badge color={finding.color} nowrap>
											{finding.label}
										</Badge>
									) : null}
									{finding.severityLabel ? (
										<Badge color={finding.severityColor} nowrap>
											{finding.severityLabel}
										</Badge>
									) : null}
								</div>
							</Cell>
							<Cell>
								<strong>{representativeOf(finding)?.name ?? "—"}</strong>
								<div style={{ color: theme.color.textFaint, fontFamily: theme.font.mono, fontSize: 11.5 }}>
									{loc(representativeOf(finding))}
								</div>
							</Cell>
							<Cell>
								{finding.right?.name ?? (finding.members ? `↔ ${finding.members.length} members` : "—")}
								<div style={{ color: theme.color.textFaint, fontFamily: theme.font.mono, fontSize: 11.5 }}>
									{finding.right ? loc(finding.right) : ""}
								</div>
							</Cell>
							<Cell>
								<strong>{conf(rowConfidence(finding))}</strong>
							</Cell>
							<Cell>
								<div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
									<SignalPills decision={finding.decision} />
								</div>
							</Cell>
							<Cell>
								{viewable(finding) ? (
									<a href={buildHref("pair", { id: finding.pairId ?? finding.id })}>{diffLabel(finding)}</a>
								) : (
									<span style={{ color: theme.color.textFaint }}>—</span>
								)}
							</Cell>
						</Grid>
					))
				)}
			</Table>
			{rows.length > PAGE_SIZE ? <Pagination page={page} pageCount={pageCount} onChange={setPage} /> : null}
		</Panel>
	);
};
