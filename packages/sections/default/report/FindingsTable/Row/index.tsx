import { Chip } from "@md-code/components/chip";
import { Column } from "@md-code/components/containers";
import { MonoText } from "@md-code/components/mono-text";
import { Row } from "@md-code/components/row";
import { ScorePills } from "@md-code/components/score-pills";
import { SubtleText } from "@md-code/components/subtle-text";
import { TextLink } from "@md-code/components/text-link";
import { ContentCell } from "@md-code/components/table";
import { Highlighted } from "@md-code/components/typography";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import { scorePillsOf } from "@md-code/sections/default/report/model/score.js";
import { confidenceOf } from "@md-code/sections/default/report/model/table.js";
import type { ReportFinding } from "@md-code/sections/default/report/model/types.js";
import { fixed, location } from "@md-code/utils/format";
import React from "react";

// One row of the findings table: what the run concluded about a finding, the two
// names, the confidence, the per-group scores and the way in. The row owns no
// vocabulary — the status key every tone comes from is the report's.

/** A cluster names no left/right place of its own: its first member stands in. */
const representativeOf = (finding: ReportFinding) =>
	finding.left ?? (Array.isArray(finding.members) && finding.members.length > 0 ? finding.members[0] : null);

/** Why a row can be opened: a pair, a cluster pair, members, or two named sides. */
const viewable = (finding: ReportFinding): boolean =>
	Boolean(finding.hasPair || finding.pairId || finding.members?.length || finding.left || finding.right);

/** The link caption a row offers, by what it can open. */
const diffLabel = (finding: ReportFinding): string =>
	finding.pairId ? "open cluster pair →" : finding.hasPair ? "open diff →" : "open details →";

export interface FindingsRowProps {
	finding: ReportFinding;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** True when the run also emits cluster rows (a representative, weakest link). */
	clusters?: boolean;
}

/**
 * One finding, drawn in the table's six columns: the kind chips, the two names
 * with their paths, the confidence, the signal pills and the way into the pair.
 * It is a fragment of cells, not a box — the table's own grid places them.
 */
export const FindingsRow = ({ finding, statusOf, clusters = false }: FindingsRowProps) => {
	const left = representativeOf(finding);
	const confidence = fixed(clusters ? confidenceOf(finding) : (finding.confidence ?? Number.NaN));

	return (
		<>
			<ContentCell>
				<Row>
					{finding.label ? (
						<Chip $status={statusOf(finding.kind ?? "")} $nowrap>
							{finding.label}
						</Chip>
					) : null}
					{finding.severityLabel ? (
						<Chip $status={statusOf(finding.severity ?? "")} $nowrap>
							{finding.severityLabel}
						</Chip>
					) : null}
				</Row>
			</ContentCell>
			<ContentCell>
				<Column>
					<Highlighted>{left?.name ?? "—"}</Highlighted>
					<MonoText $tone="faint" $size="small">
						{location(left)}
					</MonoText>
				</Column>
			</ContentCell>
			<ContentCell>
				<Column>
					<Highlighted>
						{finding.right?.name ?? (finding.members ? `↔ ${finding.members.length} members` : "—")}
					</Highlighted>
					<MonoText $tone="faint" $size="small">
						{finding.right ? location(finding.right) : ""}
					</MonoText>
				</Column>
			</ContentCell>
			<ContentCell>
				<Highlighted>{confidence}</Highlighted>
			</ContentCell>
			<ContentCell>
				<ScorePills items={scorePillsOf(finding, statusOf)} />
			</ContentCell>
			<ContentCell>
				{viewable(finding) ? (
					<TextLink href={buildHref("pair", { id: finding.pairId ?? finding.id })} $status="accent">
						{diffLabel(finding)}
					</TextLink>
				) : (
					<SubtleText>—</SubtleText>
				)}
			</ContentCell>
		</>
	);
};
