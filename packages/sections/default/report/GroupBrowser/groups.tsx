import { Empty } from "@md-code/components/empty";
import { SubtleText } from "@md-code/components/subtle-text";
import { fixed, location } from "@md-code/utils/format";

import { GroupRow, GroupTitle } from "./styles.js";
import { Chip } from "@md-code/components/chip";
import { buildHref } from "@md-code/sections/default/report/model/hash.js";
import type { ReportGroup } from "@md-code/sections/default/report/model/types.js";

export interface GroupListProps {
	groups: readonly ReportGroup[];
	/** The group the route selected, so the reader sees where they are. */
	activeId?: string;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** How many rows to draw; the rest are reachable through the links above. */
	limit?: number;
}

/**
 * The group list: one link per group, with its size, its score and where it lives.
 *
 * It renders the rows only — the panel that heads and filters them belongs to the
 * section around it, and the tone of the score chip is the report's (`statusOf`).
 */
export const GroupList = ({ groups, activeId, statusOf, limit = 300 }: GroupListProps) => {
	if (groups.length === 0) return <Empty>No groups.</Empty>;

	return (
		<>
			{groups.slice(0, limit).map((group) => (
				<GroupRow key={group.id} href={buildHref("groups", { group: group.id })} $active={activeId === group.id}>
					<GroupTitle>
						<strong style={{ overflowWrap: "anywhere" }}>{group.name}</strong>
						<Chip $nowrap>{group.count}</Chip>
						<Chip $nowrap $status={statusOf("accent")}>
							{fixed(group.maxConfidence ?? Number.NaN)}
						</Chip>
					</GroupTitle>
					<SubtleText>{group.canonical?.path ? location(group.canonical) : `${group.kind} group`}</SubtleText>
				</GroupRow>
			))}
		</>
	);
};
