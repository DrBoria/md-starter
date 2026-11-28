import { Empty } from "@md-code/components/empty";
import { Input } from "@md-code/components/input";
import { Stack } from "@md-code/components/stack";
import { SubtleText } from "@md-code/components/subtle-text";
import { ActionNote } from "@md-code/sections/default/report/Action/index.js";
import { CanonicalLine, HeadLine, Message, OpenLink, Place } from "@md-code/sections/default/report/Detail/index.js";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import { Chip } from "@md-code/components/chip";
import { fixed, location } from "@md-code/utils/format";
import React, { useState } from "react";

import { Layout, MemberScroll } from "./styles.js";
import { GroupList } from "./groups.js";
import { MemberList } from "./members.js";
import { PairPane } from "@md-code/sections/default/report/PairBrowser/pane/index.js";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import type { ReportFinding, ReportPair } from "@md-code/sections/default/report/model/types.js";
import type { ReportScreenProps } from "@md-code/sections/default/report/model/screen.js";

// Findings grouped BY SIMILARITY: one group per thing that is being reinvented
// (a canonical value matched by several locals), plus the structural groups the
// funnel produced on its own.
//
// Every group is openable, and inside a group every pair shows the diff WITH the
// decision strip — so "why are these two the same?" is answered on the code, not
// in a panel below it. Each pair also links to its own page, and the next/prev
// pair is one click away in the list at the top of the group.
//
// The view owns no vocabulary: how a group names its members ("util(s)"), which
// status key paints a kind and what a pair's diff looks like are the report's.

/** The folder screen's props: the report-screen contract, nothing of its own. */
export type GroupBrowserProps = ReportScreenProps;

/**
 * Findings grouped by similarity: the group list, its members and one pair's diff.
 *
 * The section owns the three-pane layout, the filter and the selection; the
 * group wording (`memberWord`), the tone of every badge (`statusOf`) and the
 * diff itself (this section's `PairPreview`) come from the report.
 */
export const GroupBrowser = ({
	data,
	params,
	statusOf,
	memberWord = "item(s)",
	modes,
	engine,
	snapshotDeps,
	cliNote,
	defaultMode,
	signatureNote,
	percentOf,
}: GroupBrowserProps) => {
	const [filter, setFilter] = useState("");
	const groups = data.groups.filter(
		(group) =>
			!filter ||
			group.name.toLowerCase().includes(filter.toLowerCase()) ||
			(group.canonical?.path ?? "").includes(filter),
	);
	const selected = groups.find((group) => group.id === params.group) ?? groups[0] ?? null;
	const findingsById = new Map(data.findings.map((finding) => [finding.id, finding]));
	const pairsByFinding = new Map<string, ReportPair>(data.pairs.map((pair) => [pair.findingId, pair]));
	const pairs: ReportFinding[] = [];

	if (selected) {
		for (const id of selected.findingIds) {
			const finding = findingsById.get(id);

			if (finding) pairs.push(finding);
		}
	}

	const focusId = params.id ?? pairs[0]?.id ?? null;
	const focused = pairs.find((finding) => finding.id === focusId) ?? pairs[0] ?? null;

	let body: React.ReactNode;
	if (!selected) {
		body = (
			<Panel>
				<Empty>Pick a group.</Empty>
			</Panel>
		);
	} else if (!focused) {
		body = (
			<Panel>
				<Empty>This group has no pair to diff — see its members above.</Empty>
			</Panel>
		);
	} else {
		body = (
			<Panel $status={statusOf(focused.kind ?? "")}>
				<HeadLine>
					{focused.left?.name ?? "—"} <SubtleText>vs</SubtleText> {focused.right?.name ?? "—"}{" "}
					<Chip $nowrap $status={statusOf(focused.kind ?? "")}>
						{focused.label}
					</Chip>{" "}
					<Chip $nowrap $status={statusOf("accent")}>
						{fixed(focused.confidence ?? Number.NaN)}
					</Chip>{" "}
					<OpenLink href={buildHref("pair", { id: focused.id })}>open pair →</OpenLink>
				</HeadLine>
				<Message>{focused.message}</Message>
				<PairPane
					pair={pairsByFinding.get(focused.id)}
					decision={focused.decision}
					modes={modes}
					engine={engine}
					snapshotDeps={snapshotDeps}
					cliNote={cliNote}
				defaultMode={defaultMode}
				signatureNote={signatureNote}
				percentOf={percentOf}
				/>
				{focused.fix ? <ActionNote text={focused.fix.text} /> : null}
			</Panel>
		);
	}

	return (
		<Layout>
			<Panel heading={`Groups (${groups.length})`}>
				<Input value={filter} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setFilter(event.target.value)} placeholder="Filter groups…" aria-label="Filter groups…" />
				<GroupList groups={groups} activeId={selected?.id} statusOf={statusOf} />
			</Panel>
			<Stack>
				{selected ? (
					<>
						<Panel
							heading={selected.name}
							actions={
								<>
									<Chip $status={statusOf("violet")}>{selected.kind}</Chip>
									<SubtleText>
										{selected.count} {memberWord} · {selected.duplicates} duplicate · strongest{" "}
										{fixed(selected.maxConfidence ?? Number.NaN)} · weakest {fixed(selected.minConfidence ?? Number.NaN)}
									</SubtleText>
								</>
							}
						>
							{selected.canonical ? (
								<CanonicalLine>
									Canonical: <Place>{location(selected.canonical)}</Place>
								</CanonicalLine>
							) : null}
							<MemberScroll>
								<MemberList groupId={selected.id} members={selected.members} activeId={focused?.id} />
							</MemberScroll>
						</Panel>
						{body}
					</>
				) : (
					body
				)}
			</Stack>
		</Layout>
	);
};
