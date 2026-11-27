import { theme } from "@md-code/report-shared/theme";
import React, { useState } from "react";
import { Badge, Empty, Panel, PanelHead, SearchBox, Stack, Subtle, Title } from "@md-code/components/report-ui";
import { Layout, GroupRow, GroupTitle, MemberRow, Ellipsis } from "./GroupsScreen.styles";
import { Diff } from "@md-code/component-uniqueness/report/user-report/src/components/pair/index.js";
import { buildHref } from "@md-code/component-uniqueness/report/user-report/src/utils/router.js";
import { conf, loc } from "@md-code/component-uniqueness/report/user-report/src/utils/format.js";

// Utilities grouped BY SIMILARITY: one group per thing that is being reinvented
// (a canonical util matched by several locals), plus the structural groups the
// funnel produced on its own.
//
// Every group is openable, and inside a group every pair shows the diff WITH the
// decision strip — so "why are these two the same?" is answered on the code, not
// in a panel below it. Each pair also links to its own page and the next/prev
// pair is one click away in the list at the top of the group.

/** Utilities grouped by similarity: one group per reinvented util, openable to its pairs. */
export const GroupsScreen = ({ data, params }) => {
	const [filter, setFilter] = useState("");
	const groups = data.groups.filter(
		(g) => !filter || g.name.toLowerCase().includes(filter.toLowerCase()) || (g.canonical?.path ?? "").includes(filter),
	);
	const selected = groups.find((g) => g.id === params.group) ?? groups[0] ?? null;
	const findingsById = new Map(data.findings.map((f) => [f.id, f]));
	const pairsByFinding = new Map(data.pairs.map((p) => [p.findingId, p]));
	const pairs = selected ? selected.findingIds.map((id) => findingsById.get(id)).filter(Boolean) : [];
	const focusId = params.id ?? pairs[0]?.id ?? null;
	const focused = pairs.find((f) => f.id === focusId) ?? pairs[0] ?? null;

	return (
		<Layout>
			<Panel>
				<PanelHead>
					<Title>Groups ({groups.length})</Title>
				</PanelHead>
				<SearchBox value={filter} onChange={setFilter} placeholder="Filter groups…" />
				<div style={{ marginTop: 10 }}>
					{groups.length === 0 ? (
						<Empty>No groups.</Empty>
					) : (
						groups.slice(0, 300).map((group) => (
							<GroupRow
								key={group.id}
								href={buildHref("groups", { group: group.id })}
								$active={selected && selected.id === group.id}
							>
								<GroupTitle>
									<strong style={{ overflowWrap: "anywhere" }}>{group.name}</strong>
									<Badge nowrap>{group.count}</Badge>
									<Badge color={theme.color.accent} nowrap>
										{conf(group.maxConfidence)}
									</Badge>
								</GroupTitle>
								<Subtle>{group.canonical?.path ? loc(group.canonical) : `${group.kind} group`}</Subtle>
							</GroupRow>
						))
					)}
				</div>
			</Panel>
			<Stack>
				{selected ? (
					<>
						<Panel>
							<PanelHead>
								<Title>{selected.name}</Title>
								<Badge color={theme.color.violet}>{selected.kind}</Badge>
								<Subtle>
									{selected.count} component(s) · {selected.duplicates} duplicate · strongest{" "}
									{conf(selected.maxConfidence)} · weakest {conf(selected.minConfidence)}
								</Subtle>
							</PanelHead>
							{selected.canonical ? (
								<div style={{ fontSize: 12.5, color: theme.color.textDim, marginBottom: 6 }}>
									Canonical: <code>{loc(selected.canonical)}</code>
								</div>
							) : null}
							<div style={{ maxHeight: 220, overflow: "auto" }}>
								{selected.members.map((member) => (
									<MemberRow
										key={`${member.findingId}`}
										href={buildHref("groups", { group: selected.id, id: member.findingId })}
										$active={focused && focused.id === member.findingId}
									>
										<Ellipsis>{member.name}</Ellipsis>
										<span style={{ fontFamily: "'SFMono-Regular', Menlo, monospace", fontSize: 11 }}>
											{member.path}:{member.line}
										</span>
										<Badge nowrap>{conf(member.confidence)}</Badge>
									</MemberRow>
								))}
							</div>
						</Panel>
						{focused ? (
							<Panel $accent={focused.color}>
								<PanelHead>
									<Title>
										{focused.left?.name ?? "—"} <Subtle>vs</Subtle> {focused.right?.name ?? "—"}
									</Title>
									<Badge color={focused.color}>{focused.label}</Badge>
									<Badge color={theme.color.accent} nowrap>
										{conf(focused.confidence)}
									</Badge>
									<a href={buildHref("pair", { id: focused.id })} style={{ fontSize: 12 }}>
										open pair →
									</a>
								</PanelHead>
								<div style={{ fontSize: 13, color: theme.color.textDim, marginBottom: 8 }}>{focused.message}</div>
								{pairsByFinding.get(focused.id) ? (
									<Diff pair={pairsByFinding.get(focused.id)} decision={focused.decision} signals={data.signals} />
								) : (
									<Diff pair={pairsByFinding.get(focused.id)} decision={focused.decision} signals={data.signals} />
								)}
								{focused.fix ? (
									<div style={{ marginTop: 10, fontSize: 13 }}>
										<strong style={{ color: theme.color.ok }}>Fix.</strong> {focused.fix.text}
									</div>
								) : null}
							</Panel>
						) : (
							<Panel>
								<Empty>This group has no pair to diff — see its members above.</Empty>
							</Panel>
						)}
					</>
				) : (
					<Panel>
						<Empty>Pick a group.</Empty>
					</Panel>
				)}
			</Stack>
		</Layout>
	);
};
