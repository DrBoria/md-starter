// THE PILLS. The canvas has ONE box that carries the counts: the selected entity
// (the tree's centre). It wears ONE pill per kind — `typeImport ×127 · ✕93` —
// with both directions and both sides of that kind added up, because a reader
// asks how much `typeImport` the entity has, not how much leaves and how much
// enters. The other boxes carry NO counts: a `typeImport ×11` on every barrel
// the entity reaches is the same fact repeated, so the pairs are named in the
// caption under the drawing when the reader points at the one pill.

import { pillWidthOf, textOf } from "./ribbon-words";
import type { Box, Ribbon, RibbonSeat } from "./types";

/**
 * ONE PILL PER KIND ON THE CENTRE BOX: both directions and both sides of a kind
 * add up to a single label on the selected entity's box (`import ×117`), because
 * the reader asks "how much import does this entity have", not "how much leaves
 * and how much enters". The other boxes stay bare — the boxes a pill reaches are
 * in the caption under the drawing. The side is the one carrying the most
 * instances; the arrow on each line still says which way it goes.
 */
export interface BoxPill {
	/** The box it stands on. */
	box: string;
	/** The kind every member shares. */
	kind: string;
	/** Its members: both directions, both sides, all of one kind. */
	members: Ribbon[];
	/** Where it is printed, in graph units. */
	rect: Box;
}

/** The instances the pill accounts for: every member, both ways. */
export const countOfPill = (p: BoxPill): number => p.members.reduce((sum, r) => sum + r.count, 0);

/** How many of those the architecture refuses. */
export const brokenOfPill = (p: BoxPill): number => p.members.reduce((sum, r) => sum + r.broken, 0);

/** The pill's text: `kind ×N`, `✕ kind ×N` (every instance refused), `kind ×N · ✕b`. */
export const textOfPill = (p: BoxPill): string => textOf(p.kind, countOfPill(p), brokenOfPill(p));

/** The members' seats, for the caption's list of targets. */
export const seatsOfPill = (p: BoxPill): RibbonSeat[] => p.members.flatMap((r) => r.seats);

/** The pill's distance from the box's own edge. */
export const PILL_GAP = 6;
/** Two pills of one box never sit closer than this. */
export const PILL_STEP = 15;
/** The pill's height: one text line. */
export const PILL_H = 13;

// Where a kind stands in the vocabulary: an unknown kind goes last, in its own
// first-seen order, so a consumer that passes no vocabulary still gets a stable
// stack.
export const orderOf = (kinds: readonly string[], kind: string): number => {
	const i = kinds.indexOf(kind);
	return i < 0 ? kinds.length : i;
};

// One pill's text per (box, kind): the merged count of both directions and both
// sides, in the order they were first met.
export const pillTextsOf = (ribbons: readonly Ribbon[]): string[] => {
	const merged = new Map<string, { count: number; broken: number; kind: string }>();
	for (const r of ribbons) {
		const key = `${r.box}|${r.kind}`;
		const at = merged.get(key) ?? { count: 0, broken: 0, kind: r.kind };
		merged.set(key, { count: at.count + r.count, broken: at.broken + r.broken, kind: r.kind });
	}
	return [...merged.values()].map((m) => textOf(m.kind, m.count, m.broken));
};

// How tall the tallest pill stack is: one pill per kind on the box, so a box can
// never carry more than the vocabulary has kinds.
export const pillBlockOf = (ribbons: readonly Ribbon[]): number => {
	const kinds = new Map<string, Set<string>>();
	for (const r of ribbons) {
		const set = kinds.get(r.box) ?? new Set<string>();
		kinds.set(r.box, set);
		set.add(r.kind);
	}
	return Math.max(0, ...[...kinds.values()].map((set) => (set.size - 1) * PILL_STEP + PILL_H));
};

// The side a pill is printed on: the one carrying more instances (a tie goes to
// the right, where an outgoing kind usually sits).
const sideOf = (group: readonly Ribbon[]): Ribbon["side"] => {
	const right = group.filter((r) => r.side === "right").reduce((sum, r) => sum + r.count, 0);
	const left = group.filter((r) => r.side === "left").reduce((sum, r) => sum + r.count, 0);
	return right >= left ? "right" : "left";
};

/**
 * ONE pill per kind on the CENTRE box (`centre`), printed on the side carrying
 * more instances, the kinds spread over the box's own height in the caller's
 * vocabulary order. Every other box carries no counts. Without a centre (a
 * plain graph is drawn and nothing is selected) every box keeps its pills, so a
 * consumer that selects nothing is not left without the numbers.
 * Never more pills than the vocabulary has kinds, never two closer than
 * `PILL_STEP`. Each ribbon of the group points at the same rectangle.
 */
export const boxPillsOf = (
	ribbons: readonly Ribbon[],
	positions: Map<string, Box>,
	kindOrder: readonly string[] = [],
	centre: string | null = null,
): BoxPill[] => {
	const byBox = new Map<string, Ribbon[]>();
	for (const r of ribbons) {
		const list = byBox.get(r.box) ?? [];
		byBox.set(r.box, list);
		list.push(r);
	}
	const pills: BoxPill[] = [];
	for (const [box, list] of byBox) {
		// Only the selected entity wears the numbers: its targets stay bare.
		if (centre && box !== centre) continue;
		const rect = positions.get(box);
		if (!rect) continue;
		const kinds = [...new Set(list.map((r) => r.kind))].sort((a, b) => orderOf(kindOrder, a) - orderOf(kindOrder, b));
		const step = Math.max(PILL_STEP, (rect.h - PILL_H) / Math.max(kinds.length - 1, 1));
		const total = (kinds.length - 1) * step + PILL_H;
		let y = rect.y + rect.h / 2 - total / 2;
		for (const kind of kinds) {
			const group = list.filter((r) => r.kind === kind);
			const w = pillWidthOf(textOf(kind, group.reduce((sum, r) => sum + r.count, 0), group.reduce((sum, r) => sum + r.broken, 0)));
			const rect1 = { x: sideOf(group) === "right" ? rect.x + rect.w + PILL_GAP : rect.x - PILL_GAP - w, y, w, h: PILL_H };
			for (const r of group) r.pill = rect1;
			pills.push({ box, kind, members: group, rect: rect1 });
			y += step;
		}
	}
	return pills;
};
