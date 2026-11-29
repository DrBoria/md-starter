// THE PILL'S TEXT. What one ribbon says about itself: how many places it stands
// for, which way it goes, how many boxes it reaches — and, when the architecture
// refuses them, how many of them. Plus the width of that text and the list of
// boxes the caption under the drawing prints.

import { CHAR_W } from "./edge-lines";
import type { GraphEdge, Ribbon, RibbonSeat } from "./types";

// How many instances one arrow accounts for: a finding's arrow is one fact, an
// observed one is the places that do it.
export const instancesOf = (edge: GraphEdge): number => Math.max(edge.count ?? 1, 1);

// The text of the one pill: the kind and how many instances the selected entity
// has (and how many of them the architecture refuses) — the direction is on the
// lines, the list of targets is in the caption under the drawing, so the pill
// stays short enough to sit on a box.
export const textOf = (kind: string, count: number, broken: number): string => {
	if (count > 0 && broken >= count) return `✕ ${kind} ×${count}`;
	if (broken > 0) return `${kind} ×${count} · ✕${broken}`;
	return `${kind} ×${count}`;
};

export const pillWidthOf = (text: string): number => text.length * CHAR_W + 10;
// What a ribbon's members add up to.
export const countOf = (r: Ribbon): void => {
	r.count = r.seats.reduce((sum, s) => sum + instancesOf(s.edge), 0);
	r.broken = r.seats.reduce((sum, s) => sum + (s.edge.broken ? instancesOf(s.edge) : (s.edge.refused ?? 0)), 0);
	r.others = new Set(r.seats.map((s) => s.other)).size;
	r.text = textOf(r.kind, r.count, r.broken);
};
// What a pill reaches: one `name ×count` per box at the other end of any of its
// members, the heaviest first (the caption under the drawing lists them).
export const targetsOf = (seats: readonly RibbonSeat[], labelOf: (id: string) => string, most = 6): string[] => {
	const sums = new Map<string, number>();
	for (const s of seats) sums.set(s.other, (sums.get(s.other) ?? 0) + instancesOf(s.edge));
	const sorted = [...sums.entries()].sort((a, b) => b[1] - a[1] || labelOf(a[0]).localeCompare(labelOf(b[0])));
	const head = sorted.slice(0, most).map(([id, n]) => `${labelOf(id)} ×${n}`);
	const rest = sorted.length - head.length;
	return rest > 0 ? [...head, `+${rest} more`] : head;
};
