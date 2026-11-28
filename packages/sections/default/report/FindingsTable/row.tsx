import { Chip } from "@md-code/components/chip";
import { ScorePills } from "@md-code/components/score-pills";
import { fixed, location } from "@md-code/utils/format";
import React from "react";

import { Blank, LocationNote, TableCell, TableGrid, TableLink } from "./styles.js";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import { scorePillsOf } from "@md-code/sections/default/report/model/score.js";
import { confidenceOf } from "@md-code/sections/default/report/model/table.js";
import type { ReportFinding } from "@md-code/sections/default/report/model/types.js";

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

/** One finding, drawn in the table's six columns. */
export const FindingsRow = ({ finding, statusOf, clusters = false }: FindingsRowProps) => (
	<TableGrid>
		<TableCell>
			<div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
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
			</div>
		</TableCell>
		<TableCell>
			<strong>{representativeOf(finding)?.name ?? "—"}</strong>
			<LocationNote>{location(representativeOf(finding))}</LocationNote>
		</TableCell>
		<TableCell>
			{finding.right?.name ?? (finding.members ? `↔ ${finding.members.length} members` : "—")}
			<LocationNote>{finding.right ? location(finding.right) : ""}</LocationNote>
		</TableCell>
		<TableCell>
			<strong>{fixed(clusters ? confidenceOf(finding) : (finding.confidence ?? Number.NaN))}</strong>
		</TableCell>
		<TableCell>
			<div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
				<ScorePills items={scorePillsOf(finding, statusOf)} />
			</div>
		</TableCell>
		<TableCell>
			{viewable(finding) ? (
				<TableLink href={buildHref("pair", { id: finding.pairId ?? finding.id })}>{diffLabel(finding)}</TableLink>
			) : (
				<Blank>—</Blank>
			)}
		</TableCell>
	</TableGrid>
);
