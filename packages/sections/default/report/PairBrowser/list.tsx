import { Empty } from "@md-code/components/empty";
import { Input } from "@md-code/components/input";
import { Pagination } from "@md-code/components/pagination";
import { Panel } from "@md-code/sections/default/report/Panel/index.js";
import { Chip } from "@md-code/components/chip";
import { fixed } from "@md-code/utils/format";
import { ellipsisPath } from "@md-code/utils/text";
import React from "react";

import { Item, ItemConf, ItemHead, ItemMeta, ItemName, List } from "./styles.js";
import type { ReportFinding } from "@md-code/sections/default/report/model/types.js";

// ── THE LIST OF FINDINGS ────────────────────────────────────────────────────
//
// The pair screen is reached with ONE finding open and a hundred beside it: the
// reader filters, opens, comes back. This file draws that list; the screen owns
// what it shows — the query, the page, and which finding is open — because the
// open finding has to be on the page the list is showing.
//
// The words are the report's own: the label of a finding is a datum, the
// confidence a number, the paths the payload's.

/** How many findings one page of the list holds. */
export const LIST_PAGE = 100;

export interface PairListProps {
	/** The page of findings to draw. */
	findings: readonly ReportFinding[];
	/** How many findings the whole list holds — the count in the heading. */
	total: number;
	/** The finding on screen, when the route names one. */
	selected?: string;
	/** The link of one finding's page. */
	hrefOf: (id: string) => string;
	/** A finding kind → a key of the nearest zone's status map (the label chip). */
	statusOf: (key: string) => string | undefined;
	/** The filter the reader typed. */
	query: string;
	onQuery: (query: string) => void;
	/** The page on screen, zero-based. */
	page: number;
	pageCount: number;
	onPage: (page: number) => void;
}

/**
 * The findings beside the open pair: a filter, the links and their pager. It
 * navigates — a link opens the finding's own page — so nothing here owns the
 * selection: the route does.
 */
export const PairList = ({
	findings,
	total,
	selected,
	hrefOf,
	statusOf,
	query,
	onQuery,
	page,
	pageCount,
	onPage,
}: PairListProps) => {
	const items: React.ReactNode[] = [];
	for (const finding of findings) {
		const right = finding.right?.name ?? (finding.members ? `↔ ${finding.members.length} members` : "—");

		items.push(
			<Item key={finding.id} href={hrefOf(finding.id)} $active={finding.id === selected}>
				<ItemHead>
					{finding.label ? (
						<Chip $status={statusOf(finding.kind ?? "")} $nowrap>
							{finding.label.slice(0, 4)}
						</Chip>
					) : null}
					<ItemName>
						{finding.left?.name ?? "—"} → {right}
					</ItemName>
					<ItemConf>{fixed(finding.confidence ?? Number.NaN)}</ItemConf>
				</ItemHead>
				{finding.left?.path ? <ItemMeta>{ellipsisPath(finding.left.path, 2)}</ItemMeta> : null}
			</Item>,
		);
	}

	return (
		<Panel heading={`Findings (${total})`}>
			<Input
				value={query}
				onChange={(event: React.ChangeEvent<HTMLInputElement>) => onQuery(event.target.value)}
				placeholder="Filter by name or id…"
				aria-label="Filter by name or id…"
			/>
			<List>{items.length === 0 ? <Empty>Nothing matches.</Empty> : items}</List>
			{pageCount > 1 ? (
				<Pagination totalPages={pageCount} currentPage={page + 1} onPageChange={(next) => onPage(next - 1)} />
			) : null}
		</Panel>
	);
};
