import { Chip } from "@md-code/components/chip";
import { fixed } from "@md-code/utils/format";

import { Ellipsis, MemberPath, MemberRow } from "./styles.js";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import type { ReportMember } from "@md-code/sections/default/report/model/types.js";

export interface MemberListProps {
	/** The group whose members these are; its id is part of every link. */
	groupId: string;
	members: readonly ReportMember[];
	/** The pair currently open, so the reader sees which member they are reading. */
	activeId?: string;
}

/**
 * The members of one group: every place the shared thing is written, with its score.
 *
 * A member links to its own pair inside the group, so the diff follows the click;
 * naming and highlighting stay the section's, the wording comes as props.
 */
export function MemberList({ groupId, members, activeId }: MemberListProps) {
	return (
		<>
			{members.map((member) => (
				<MemberRow
					key={member.findingId}
					href={buildHref("groups", { group: groupId, id: member.findingId })}
					$active={activeId === member.findingId}
				>
					<Ellipsis>{member.name}</Ellipsis>
					<MemberPath>{`${member.path}:${member.line}`}</MemberPath>
					<Chip $nowrap>{fixed(member.confidence ?? Number.NaN)}</Chip>
				</MemberRow>
			))}
		</>
	);
}
