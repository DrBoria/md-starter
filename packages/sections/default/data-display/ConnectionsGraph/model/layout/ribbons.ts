// THE RIBBONS. One kind leaving (or entering) one side of one box is ONE wire:
// its arrows share a single port on the box and a single lane in the strip, so
// they run together and fan out only where they land. A box side is a STACK of
// ribbons in the order of the caller's kind vocabulary (the same order the
// filter chips read), the members of a ribbon a couple of pixels apart,
// neighbouring ribbons a clear gap apart. The pills are NOT per ribbon: one pill
// per (box, kind) — see `pills.ts`. When the box is too short for that stack the
// step shrinks to zero and the ribbons become the only thing that needs room:
// the box keeps the height it had.

import { countOf, pillWidthOf } from "./ribbon-words";
import { PILL_H, orderOf, pillTextsOf } from "./pills";
import type { Box, GraphEdge, Ribbon } from "./types";
import type { Plan } from "./routing";

/** Two members of one ribbon: close enough to read as one wire. */
export const STEP = 2.5;
/** Two ribbons of one box side: far enough to be told apart. */
export const GAP = 12;

type End = { box: string; side: Ribbon["side"]; dir: Ribbon["dir"]; other: string; edge: GraphEdge };

/** The key of one box side's ribbon stack. */
const cellKeyOf = (box: string, side: string): string => `${box}|${side}`;

/** The key of one ribbon — also the key of its lane. */
const ribbonKeyOf = (box: string, side: string, kind: string): string => `${box}|${side}|${kind}`;

// The two ends of one routed arrow: it leaves one side of its source and enters
// one side of its target, and `forward` says which sides those are.
const endsOf = (p: Plan): End[] => {
	const outSide: Ribbon["side"] = p.forward ? "right" : "left";
	const inSide: Ribbon["side"] = p.forward ? "left" : "right";
	return [
		{ box: p.edge.from, side: outSide, dir: "out", other: p.edge.to, edge: p.edge },
		{ box: p.edge.to, side: inSide, dir: "in", other: p.edge.from, edge: p.edge },
	];
};


const blankRibbon = (end: End): Ribbon => ({
	box: end.box,
	side: end.side,
	dir: end.dir,
	kind: end.edge.kind,
	count: 0,
	broken: 0,
	others: 0,
	seats: [],
	y: 0,
	pill: { x: 0, y: 0, w: 0, h: PILL_H },
	text: "",
});


/**
 * Every box side's ribbon stack, ordered by the caller's kind vocabulary — the
 * same order the filter chips read, so `typeImport` is the third chip AND the
 * third ribbon. Pure: nothing is placed yet.
 */
export const cellsOf = (plans: readonly Plan[], kindOrder: readonly string[] = []): Map<string, Ribbon[]> => {
	const cells = new Map<string, Ribbon[]>();
	const ribbonAt = (end: End): Ribbon => {
		const key = cellKeyOf(end.box, end.side);
		const list = cells.get(key) ?? [];
		cells.set(key, list);
		const found = list.find((r) => r.kind === end.edge.kind && r.dir === end.dir);
		if (found) return found;
		const made = blankRibbon(end);
		list.push(made);
		return made;
	};
	for (const p of plans) for (const end of endsOf(p)) ribbonAt(end).seats.push({ edge: end.edge, other: end.other, y: 0 });
	for (const list of cells.values()) {
		list.sort(
			(a, b) =>
				orderOf(kindOrder, a.kind) - orderOf(kindOrder, b.kind) ||
				(a.dir === b.dir ? 0 : a.dir === "out" ? -1 : 1),
		);
		for (const r of list) countOf(r);
	}
	return cells;
};

/**
 * Place every ribbon: its seats on its own box side (2.5 px apart inside a
 * kind, `GAP` between kinds, the whole stack centred on the box and compressed
 * only when the box is too short), and its one pill beside it.
 */
export const placeRibbons = (
	cells: Map<string, Ribbon[]>,
	positions: Map<string, Box>,
): { ribbons: Ribbon[]; portY: (id: string, side: string, edge: GraphEdge) => number } => {
	const byKey = new Map<string, Ribbon>();
	const ribbons: Ribbon[] = [];
	for (const [key, list] of cells) {
		const [id = "", side = ""] = key.split("|");
		const box = positions.get(id);
		if (!box) continue;
		const members = list.reduce((sum, r) => sum + r.seats.length, 0);
		const avail = Math.max(box.h - 10, 8);
		const gap = list.length > 1 ? Math.min(GAP, avail / (list.length - 1)) : GAP;
		const room = Math.max(avail - (list.length - 1) * gap, 0);
		const step = members > list.length ? Math.min(STEP, room / (members - list.length)) : 0;
		const total = (list.length - 1) * gap + step * (members - list.length);
		let cursor = box.y + box.h / 2 - total / 2;
		for (const r of list) {
			// Ordered by the other box's y, so the members of one ribbon never cross.
			r.seats.sort((a, b) => (positions.get(a.other)?.y ?? 0) - (positions.get(b.other)?.y ?? 0));
			const span = (r.seats.length - 1) * step;
			r.seats.forEach((s, i) => {
				s.y = cursor + i * step;
			});
			r.y = cursor + span / 2;
			cursor += span + gap;
			byKey.set(ribbonKeyOf(id, side, r.kind), r);
			ribbons.push(r);
		}
	}
	const portY = (id: string, side: string, edge: GraphEdge): number => {
		const seat = byKey.get(ribbonKeyOf(id, side, edge.kind))?.seats.find((s) => s.edge === edge);
		if (seat) return seat.y;
		const box = positions.get(id) ?? { x: 0, y: 0, w: 0, h: 0 };
		return box.y + box.h / 2;
	};
	return { ribbons, portY };
};

// The strip between two columns must fit TWO pill columns (one at each end).
export const ribbonGapOf = (ribbons: readonly Ribbon[]): number => {
	const widths = pillTextsOf(ribbons).map(pillWidthOf);
	if (!widths.length) return 0;
	return Math.max(...widths) * 2 + 44;
};

// The margin the outer columns need, so their own pills are never clipped.
export const ribbonMarginOf = (ribbons: readonly Ribbon[]): number => {
	const widths = pillTextsOf(ribbons).map(pillWidthOf);
	if (!widths.length) return 0;
	return Math.max(...widths) + 10;
};
