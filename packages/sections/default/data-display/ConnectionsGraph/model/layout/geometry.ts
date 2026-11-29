// WHERE THE BOXES GO and how tall each is. A box must fit ITS OWN text (title,
// listed lines, self-relation badges) AND its ribbons' ports — a stack of kinds
// needs a couple of pixels per member — so it keeps room for the arrows leaving
// it. Columns are centred in the band; the outer ones keep a margin for their
// own pills.

import { COL, textFlow } from "./text-flow";
import { pillSize } from "./edge-lines";
import { PAD, LANE } from "./routing";
import type { Plan } from "./routing";
import type { GraphNode, Box } from "./types";

// How many plans touch each id (a self-loop counts once).
const touchingOf = (plans: readonly Plan[]): Map<string, number> => {
	const touching = new Map<string, number>();
	for (const p of plans) {
		for (const id of [p.edge.from, p.edge.to]) if (!touching.has(id)) touching.set(id, 0);
		touching.set(p.edge.from, (touching.get(p.edge.from) ?? 0) + 1);
		if (p.edge.to !== p.edge.from) touching.set(p.edge.to, (touching.get(p.edge.to) ?? 0) + 1);
	}
	return touching;
};

// The height of one box: its text block, its ports, and the column minimum. A
// consumer that lays the graph out itself (`column`) gets the box's OWN height —
// ports packed inside it — so a side box is never a tall empty rectangle.
const heightMaker = (
	nodes: readonly GraphNode[],
	plans: readonly Plan[],
	loopsOf: (id: string) => number,
): ((id: string) => number) => {
	const touching = touchingOf(plans);
	const natural = nodes.some((n) => n.column != null);
	const labelH = plans.length ? Math.max(...plans.map((p) => pillSize(p.edge).h)) : 12;
	const nodeById = new Map(nodes.map((n) => [n.id, n]));
	const textHeightOf = (id: string): number => textFlow(nodeById.get(id), loopsOf(id)).height;
	return (id) => {
		if (natural) return Math.max(COL.row, textHeightOf(id));
		const n = touching.get(id) ?? 0;
		const needed = (n + 1) * (labelH + 12) - 12;
		return Math.max(COL.row, Math.min(needed, 420), textHeightOf(id));
	};
};

// The band's geometry: the free space above and below (the channel lanes). The
// pills sit beside the boxes now, so nothing here reserves room for a label.
const bandSpace = (above: readonly Plan[], below: readonly Plan[]): { topSpace: number; bottomSpace: number } => {
	const topSpace = above.length ? PAD * 2 + (above.length - 1) * LANE : PAD;
	const bottomSpace = below.length ? PAD * 2 + (below.length - 1) * LANE : PAD;
	return { topSpace, bottomSpace };
};

// The row slots of a hinted drawing: row i is as tall as the tallest box in it.
const rowSlots = (ordered: readonly (readonly [number, GraphNode[]])[], heightOf: (id: string) => number): number[] => {
	const count = Math.max(...ordered.map(([, list]) => list.length), 0);
	return Array.from({ length: count }, (_, i) =>
		Math.max(COL.row, ...ordered.map(([, list]) => (list[i] ? heightOf(list[i].id) : 0))) + COL.gapY,
	);
};

// Place every box. Without a hint, columns are centred in the band and each box is
// as tall as its own text; WITH the hint the columns share their ROWS — every box
// sits centred in its row, so the first box of every column is on the same line.
// `margin` is the room the outer columns keep on the left for their pills.
export const positionsOf = (
	columns: Map<number, GraphNode[]>,
	heightOf: (id: string) => number,
	gap: number,
	topSpace: number,
	rows = false,
	margin = 0,
): { positions: Map<string, Box>; band: number; top: number } => {
	const ordered = [...columns.entries()].sort((a, b) => a[0] - b[0]);
	const slot = rows ? rowSlots(ordered, heightOf) : null;
	const heightOfColumn = (list: GraphNode[]): number =>
		slot
			? list.reduce((sum, _, i) => sum + (slot[i] ?? COL.row + COL.gapY), 0)
			: list.reduce((sum, n) => sum + heightOf(n.id), 0) + (list.length - 1) * COL.gapY;
	const columnHeights = new Map(ordered.map(([r, list]) => [r, heightOfColumn(list)] as const));
	const band = Math.max(...columnHeights.values(), COL.row);
	const top = topSpace;
	const positions = new Map<string, Box>();
	for (const [r, list] of ordered) {
		const startY = slot ? top : top + (band - (columnHeights.get(r) ?? 0)) / 2;
		let cursor = startY;
		list.forEach((n, i) => {
			const h = heightOf(n.id);
			const slotH = slot ? (slot[i] ?? COL.row + COL.gapY) : h + COL.gapY;
			positions.set(n.id, { x: margin + r * (COL.width + gap), y: slot ? cursor + (slotH - COL.gapY - h) / 2 : cursor, w: COL.width, h });
			cursor += slotH;
		});
	}
	return { positions, band, top };
};

export { heightMaker, bandSpace };
