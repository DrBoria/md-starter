import { Empty } from "@md-code/components/empty";
import { SubtleText } from "@md-code/components/subtle-text";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import { Chip } from "@md-code/components/chip";
import { fixed, location } from "@md-code/utils/format";
import { ellipsisPath } from "@md-code/utils/text";
import React from "react";

import { PairPane } from "./index.js";
import { Body, Loc, Locs, MemberMeta, MemberTab, Message, Stand, Switcher, SwitcherLabel } from "./styles.js";
import { Nav } from "./nav.js";
import type { PairPanelProps } from "./types.js";
import { PairMembers } from "./members.js";

// ── THE OPEN PAIR, IN FULL ──────────────────────────────────────────────────
//
// What the right pane of the pair screen holds once a finding is chosen: what
// the run decided about it, where the two sides are, the cluster it belongs to,
// and then the board — or, for a finding the board cannot draw, the function body
// or the reason it was set aside. Below it, the members a cluster absorbed.
//
// Every branch is a branch of the PAYLOAD, not a choice of this file: a finding
// either has a pair, a body, or a sentence explaining its silence.

/** The word the run uses for one absorbed item. */
const MEMBER_WORD = "member(s)";


/**
 * The pair the route opened: its verdict, its two places, the cluster switches,
 * the board and the members. It draws; the screen owns which finding that is.
 */
export const PairPanel = ({
	finding,
	pair,
	modes,
	hrefOf,
	statusOf,
	prev,
	next,
	groupHref,
	note,
	snapshotDeps,
	tokenize,
	engine,
	cliNote,
	defaultMode,
	signatureNote,
	percentOf,
}: PairPanelProps) => {
	if (!finding) {
		return (
			<Panel>
				<Empty>No findings with a diff.</Empty>
			</Panel>
		);
	}

	const members = finding.members ?? [];
	const clusterMembers = finding.clusterMembers ?? [];
	const dropped = typeof finding.dropped === "object" && finding.dropped !== null ? finding.dropped : null;
	const headline = finding.right?.name ?? (members.length > 0 ? `↔ ${members.length} members` : "—");
	const weakest = finding.clusterConfidence;

	return (
		<>
			<Panel
				$status={statusOf(finding.kind ?? "")}
				heading={
					<>
						{finding.left?.name ?? "—"} <SubtleText>vs</SubtleText> {headline}
					</>
				}
				actions={
					<>
						{finding.label ? <Chip $status={statusOf(finding.kind ?? "")}>{finding.label}</Chip> : null}
						{finding.severityLabel ? (
							<Chip $status={statusOf(finding.severity ?? "")} $nowrap>
								{finding.severityLabel}
							</Chip>
						) : null}
						<Chip $status="accent" $nowrap>
							{fixed(finding.confidence ?? Number.NaN)}
						</Chip>
						{Number.isFinite(weakest) ? (
							<Chip $status={statusOf(finding.kind ?? "")} $nowrap>
								cluster weakest {fixed(weakest ?? Number.NaN)}
							</Chip>
						) : null}
						{note}
						<Nav prev={prev} next={next} groupHref={groupHref} hrefOf={hrefOf} />
					</>
				}
			>
				<Message>{finding.message}</Message>
				<Locs>
					<span>
						local <Loc>{location(finding.left)}</Loc>
					</span>
					<span>
						canonical <Loc>{location(finding.right)}</Loc>
					</span>
				</Locs>
				{clusterMembers.length > 0 ? (
					<Switcher>
						<SwitcherLabel>right column</SwitcherLabel>
						{clusterMembers.map((member) => (
							<MemberTab key={member.id} href={hrefOf(member.id)} $active={member.id === finding.id}>
								<strong>{member.name ?? "—"}</strong>
								<MemberMeta>
									{ellipsisPath(member.path, 2)}:{member.line ?? "?"} · {fixed(member.confidence ?? Number.NaN)}
								</MemberMeta>
							</MemberTab>
						))}
					</Switcher>
				) : null}
				{pair === undefined ? (
					finding.body ? (
						<Body>{finding.body}</Body>
					) : (
						<Stand>
							{dropped ? (
								<>
									Filtered out by <strong>{dropped.filter ?? "filter"}</strong>:{" "}
									{dropped.reason ?? "a filter explained it away"}. The two sides are shown above.
								</>
							) : members.length > 0 ? (
								<>
									{members.length} {MEMBER_WORD} — listed below.
								</>
							) : (
								<>This finding has no side-by-side diff.</>
							)}
						</Stand>
					)
				) : (
					<PairPane
						pair={pair}
						decision={finding.decision}
						modes={modes}
						snapshotDeps={snapshotDeps}
						tokenize={tokenize}
						engine={engine}
						cliNote={cliNote}
						defaultMode={defaultMode}
						signatureNote={signatureNote}
						percentOf={percentOf}
					/>
				)}
			</Panel>
			<PairMembers members={members} />
		</>
	);
};
