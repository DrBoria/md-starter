import { theme } from "@md-code/report-shared/theme";
import React, { useEffect, useMemo, useState } from "react";
import {
	Badge,
	Empty,
	Pagination,
	Panel,
	PanelHead,
	SearchBox,
	Stack,
	Subtle,
	Title,
} from "@md-code/components/report-ui";
import {
	Layout,
	List,
	Item,
	ItemName,
	Ellipsis,
	Nav,
	Switcher,
	SwitcherLabel,
	MemberTab,
	MemberMeta,
} from "./PairScreen.styles";
import { Diff } from "@md-code/utils-uniqueness/report/user-report/src/components/pair/index.js";
import { buildHref } from "@md-code/utils-uniqueness/report/user-report/src/utils/router.js";
import { conf, loc, shortPath } from "@md-code/utils-uniqueness/report/user-report/src/utils/format.js";

// One pair, full size, WITH A WAY OUT.
//
// The first version of this screen showed exactly one finding and nothing else,
// which made "open the next one" a mystery. It is now a list plus a detail: the
// list on the left is every finding that has a diff (filterable), the current
// one is marked, and prev/next are keyboard-ish links at the top. The address
// still carries the id (`#/pair?id=…`), so a finding can be sent to a colleague.

// One page of the list at a time; the pager walks the rest (no hard cap).
const PAGE_SIZE = 100;

// EVERY finding is openable: a real pair, a cluster's representative pair
// (`pairId`), or a detail view built from its members / two sides.
const viewable = (finding) =>
	Boolean(
		finding.hasPair || finding.pairId || finding.members?.length || finding.left || finding.right || finding.body,
	);

/** One pair at full size: a filterable list of findings beside the current diff. */
export const PairScreen = ({ data, params }) => {
	const [filter, setFilter] = useState("");
	const [page, setPage] = useState(0);
	const findings = data.findings;
	const pairsByFinding = useMemo(() => new Map(data.pairs.map((p) => [p.findingId, p])), [data.pairs]);
	const groupsById = useMemo(() => {
		const map = new Map();
		for (const group of data.groups) for (const id of group.findingIds) map.set(id, group);

		return map;
	}, [data.groups]);

	// EVERY finding is listed (it must be openable). A cluster row has no pair of
	// its own — it opens its representative↔member pair; its per-member pair views
	// stay reachable by link but do not flood the list.
	const ordered = findings.filter((f) => viewable(f) && !f.clusterPair);
	const visible = ordered.filter(
		(f) =>
			!filter ||
			f.id.toLowerCase().includes(filter.toLowerCase()) ||
			(f.left?.name ?? "").includes(filter) ||
			(f.right?.name ?? "").includes(filter),
	);
	// A cluster row (id `cluster:…`) opens its first representative↔member pair; a
	// dropped / member-only finding opens its own detail view.
	const selected = findings.find((f) => f.id === params.id) ?? null;
	const redirected =
		selected && !selected.hasPair && selected.pairId ? (findings.find((f) => f.id === selected.pairId) ?? null) : null;
	const current = selected ? (selected.hasPair ? selected : (redirected ?? selected)) : (ordered[0] ?? null);
	const index = current ? visible.findIndex((f) => f.id === current.id) : -1;
	const prev = index > 0 ? visible[index - 1] : null;
	const next = index >= 0 && index < visible.length - 1 ? visible[index + 1] : null;

	const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
	// A new filter starts the reader at the top of the new list.
	useEffect(() => {
		setPage(0);
	}, [filter]);
	// The current finding is always on screen: opening a deep link (or prev/next
	// across a page boundary) jumps the list to the page that holds it.
	useEffect(() => {
		if (index >= 0) setPage(Math.floor(index / PAGE_SIZE));
	}, [index]);
	// A narrower filter can strand the reader past the last page: step back in.
	useEffect(() => {
		if (page > pageCount - 1) setPage(pageCount - 1);
	}, [page, pageCount]);
	const pageRows = visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

	return (
		<Layout>
			<Panel>
				<PanelHead>
					<Title>Findings ({ordered.length})</Title>
				</PanelHead>
				<SearchBox value={filter} onChange={setFilter} placeholder="Filter by name or id…" />
				<List>
					{visible.length === 0 ? (
						<Empty>Nothing matches.</Empty>
					) : (
						pageRows.map((finding) => (
							<Item
								key={finding.id}
								href={buildHref("pair", { id: finding.id })}
								$active={current && current.id === finding.id}
								$color={finding.color}
							>
								<ItemName>
									{finding.label ? (
										<Badge color={finding.color} nowrap>
											{finding.label.slice(0, 4)}
										</Badge>
									) : null}
									<Ellipsis>
										{finding.left?.name ?? "—"} → {finding.right?.name ?? "—"}
									</Ellipsis>
									<span style={{ marginLeft: "auto", opacity: 0.8 }}>{conf(finding.confidence)}</span>
								</ItemName>
								<Subtle>{shortPath(finding.left?.path, 2)}</Subtle>
							</Item>
						))
					)}
				</List>
				{visible.length > PAGE_SIZE ? <Pagination page={page} pageCount={pageCount} onChange={setPage} /> : null}
			</Panel>
			<Stack>
				{current ? (
					<>
						<Panel $accent={current.color ?? theme.color.accent}>
							<PanelHead>
								<Title>
									{current.left?.name ?? "—"} <Subtle>vs</Subtle>{" "}
									{current.right?.name ?? (current.members?.length ? `↔ ${current.members.length} members` : "—")}
								</Title>
								{current.label ? <Badge color={current.color ?? theme.color.accent}>{current.label}</Badge> : null}
								{current.severityLabel ? (
									<Badge color={current.severityColor} nowrap>
										{current.severityLabel}
									</Badge>
								) : null}
								<Badge color={theme.color.accent} nowrap>
									{conf(current.confidence)}
								</Badge>
								{Number.isFinite(current.clusterConfidence) ? (
									<Badge color={current.color ?? theme.color.accent} nowrap>
										cluster weakest {conf(current.clusterConfidence)}
									</Badge>
								) : null}
								<Nav>
									{prev ? (
										<a href={buildHref("pair", { id: prev.id })}>← {prev.left?.name ?? prev.id.slice(0, 12)}</a>
									) : (
										<span style={{ opacity: 0.4 }}>←</span>
									)}
									{next ? (
										<a href={buildHref("pair", { id: next.id })}>{next.left?.name ?? next.id.slice(0, 12)} →</a>
									) : (
										<span style={{ opacity: 0.4 }}>→</span>
									)}
									{groupsById.get(current.id) ? (
										<a href={buildHref("groups", { group: groupsById.get(current.id).id })}>group</a>
									) : null}
								</Nav>
							</PanelHead>
							<div style={{ fontSize: 13, color: theme.color.textDim, marginBottom: 8 }}>{current.message}</div>
							<div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, marginBottom: 8 }}>
								<span>
									local <code>{loc(current.left)}</code>
								</span>
								<span>
									canonical <code>{loc(current.right)}</code>
								</span>
							</div>
							{current.clusterMembers?.length ? (
								<Switcher>
									<SwitcherLabel>right column</SwitcherLabel>
									{current.clusterMembers.map((member) => (
										<MemberTab
											key={member.id}
											href={buildHref("pair", { id: member.id })}
											$active={member.id === current.id}
										>
											<strong>{member.name ?? "—"}</strong>
											<MemberMeta>
												{shortPath(member.path, 2)}:{member.line ?? "?"} · {conf(member.confidence)}
											</MemberMeta>
										</MemberTab>
									))}
								</Switcher>
							) : null}
							{pairsByFinding.get(current.id) ? (
								<Diff pair={pairsByFinding.get(current.id)} decision={current.decision} signals={data.signals} />
							) : current.body ? (
								// A trash one-liner has no second side to diff. The board cannot draw a
								// one-column ribbon, so the function body itself is the evidence here.
								<pre
									style={{
										margin: 0,
										padding: "8px 10px",
										background: theme.color.panelAlt,
										border: `1px solid ${theme.color.border}`,
										borderRadius: theme.radius.sm,
										overflow: "auto",
										fontSize: 12.5,
										fontFamily: theme.font.mono,
									}}
								>
									{current.body}
								</pre>
							) : (
								<div
									style={{
										padding: "8px 10px",
										background: theme.color.panelAlt,
										border: `1px solid ${theme.color.border}`,
										borderRadius: theme.radius.sm,
										fontSize: 12.5,
										color: theme.color.textDim,
									}}
								>
									{current.dropped ? (
										<>
											Filtered out by <strong>{current.dropped.filter ?? "filter"}</strong>:{" "}
											{current.dropped.reason ?? "a filter explained it away"}. The two sides are shown above.
										</>
									) : current.members?.length ? (
										<>{current.members.length} member(s) — listed below.</>
									) : (
										<>This finding has no side-by-side diff.</>
									)}
								</div>
							)}
						</Panel>
						{current.members?.length ? (
							<Panel>
								<PanelHead>
									<Title>Members ({current.members.length})</Title>
								</PanelHead>
								{current.members.map((member) => (
									<div
										key={`${member.path}:${member.line}:${member.name}`}
										style={{ fontSize: 13, padding: "3px 0", borderBottom: `1px dashed ${theme.color.border}` }}
									>
										<strong>{member.name}</strong> <code style={{ color: theme.color.textDim }}>{loc(member)}</code>{" "}
										<Subtle>{conf(member.confidence)}</Subtle>
									</div>
								))}
							</Panel>
						) : null}
					</>
				) : (
					<Panel>
						<Empty>No findings with a diff.</Empty>
					</Panel>
				)}
			</Stack>
		</Layout>
	);
};
