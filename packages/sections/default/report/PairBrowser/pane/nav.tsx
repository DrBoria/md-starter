import React from "react";

import { NavLink, NavRow, Spent } from "./styles.js";
import type { PairPanelProps } from "./types.js";
import type { ReportFinding } from "@md-code/sections/default/report/model/types.js";

// ── THE WAY OUT OF ONE PAIR ─────────────────────────────────────────────────
//
// The list beside the board is a hundred rows long and the reader arrived by
// link: the head of the panel carries the neighbours' names and the group the
// canonical item heads. There is always a link where there is a neighbour, and a
// dimmed arrow where there is not — the shape never moves.

/** The name a neighbour link shows: its local name, or a prefix of its id. */
const nameOf = (finding: ReportFinding): string => finding.left?.name ?? finding.id.slice(0, 12);

/** The previous/next/group links of the open pair. */
export const Nav = ({
	prev,
	next,
	groupHref,
	hrefOf,
}: Pick<PairPanelProps, "prev" | "next" | "groupHref" | "hrefOf">) => (
	<NavRow>
		{prev ? (
			<NavLink href={hrefOf(prev.id)}>← {nameOf(prev)}</NavLink>
		) : (
			<Spent>←</Spent>
		)}
		{next ? (
			<NavLink href={hrefOf(next.id)}>{nameOf(next)} →</NavLink>
		) : (
			<Spent>→</Spent>
		)}
		{groupHref === undefined ? null : <NavLink href={groupHref}>group</NavLink>}
	</NavRow>
);
