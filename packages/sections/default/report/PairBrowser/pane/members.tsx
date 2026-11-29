import { SubtleText } from "@md-code/components/subtle-text";
import { Panel } from "@md-code/sections/default/report/Panel/index";
import { fixed, location } from "@md-code/utils/format";

import { MemberPlace, MemberRow } from "./styles";
import type { ReportMember } from "@md-code/sections/default/report/model/types";

export interface PairMembersProps {
	members: readonly ReportMember[];
}

/**
 * The places a finding lives, listed under its diff: name, location and score.
 *
 * A finding about a cluster has several; a finding about one pair has none, and
 * then this renders nothing at all.
 */
export function PairMembers({ members }: PairMembersProps) {
	if (members.length === 0) return null;

	return (
		<Panel heading={`Members (${members.length})`}>
			{members.map((member) => (
				<MemberRow key={`${member.path}:${member.line}:${member.name}`}>
					<strong>{member.name}</strong> <MemberPlace>{location(member)}</MemberPlace>{" "}
					<SubtleText>{fixed(member.confidence ?? Number.NaN)}</SubtleText>
				</MemberRow>
			))}
		</Panel>
	);
}
