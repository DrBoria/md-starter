// THE GRAPH LAYOUT assembly: columns from the edges, boxes sized for their text
// and ports, arrows folded into ribbons and routed through the ribs' lanes, one
// pill per (box, kind) beside its box. The pieces live in `layout/`; this module
// is the assembly only, and the public answer (`positions`, `width`, `height`,
// `links`, `ribbons`, `pills`) is what the canvas draws.

import { COL } from "./layout/text-flow";
import { columnsOf } from "./layout/columns";
import { plansOf, assignLanes, linkOf, PAD } from "./layout/routing";
import { heightMaker, bandSpace, positionsOf } from "./layout/geometry";
import { lanesOf } from "./layout/lanes";
import { cellsOf, placeRibbons, ribbonGapOf, ribbonMarginOf } from "./layout/ribbons";
import { boxPillsOf, pillBlockOf } from "./layout/pills";
import { treeOf } from "./layout/tree";
import type { Trunk } from "./layout/tree";
import type { BoxPill } from "./layout/pills";
import { foldEdges } from "./fold";
import type { GraphNode, GraphEdge, Box, Link, Ribbon } from "./layout/types";

// The strip an arrow crosses when it is too tight for a lane of its own.
const STUB = 8;

// The routed links: one per plan, through its ports and lanes.
type RouteCtx = {
	positions: Map<string, Box>;
	portY: (id: string, side: string, edge: GraphEdge) => number;
	out: Map<string, number>;
	in: Map<string, number>;
	bottomLaneY: number;
};

// The ribbon key of an arrow's end: the box, the side, the kind — the same triple
// `ribbons.ts` groups by, so a port, a lane and a pill always agree.
const ribbonKey = (id: string, side: string, kind: string): string => `${id}|${side}|${kind}`;

// The x where an arrow leaves/enters its box, the y of its ports, and the side it
// uses at each end.
const endsOf = (
	p: ReturnType<typeof plansOf>[number],
	ctx: RouteCtx,
): { exitX: number; entryX: number; y1: number; y2: number; outSide: string; inSide: string } => {
	const { positions, portY } = ctx;
	const a = positions.get(p.edge.from) ?? { x: 0, y: 0, w: 0, h: 0 };
	const b = positions.get(p.edge.to) ?? { x: 0, y: 0, w: 0, h: 0 };
	const exitX = p.forward ? a.x + a.w : a.x;
	const entryX = p.forward ? b.x : b.x + b.w;
	const outSide = p.forward ? "right" : "left";
	const inSide = p.forward ? "left" : "right";
	const y1 = portY(p.edge.from, outSide, p.edge);
	const y2 = portY(p.edge.to, inSide, p.edge);
	return { exitX, entryX, y1, y2, outSide, inSide };
};

// One plan's geometry: its ends, its ribbon's lane positions, and its channel
// height. An arrow of a kind shares its kind's lane, so a ribbon is ONE wire.
const geoOf = (
	p: ReturnType<typeof plansOf>[number],
	ctx: RouteCtx,
): { exitX: number; entryX: number; y1: number; y2: number; vOut: number; vIn: number; laneY: number } => {
	const { out, in: inn, bottomLaneY } = ctx;
	const { exitX, entryX, y1, y2, outSide, inSide } = endsOf(p, ctx);
	const dir = p.forward ? 1 : -1;
	const vOut = out.get(ribbonKey(p.edge.from, outSide, p.edge.kind)) ?? exitX + dir * STUB;
	const vIn = inn.get(ribbonKey(p.edge.to, inSide, p.edge.kind)) ?? entryX - dir * STUB;
	const laneY = p.side === "above" ? (p.lane ?? 0) : bottomLaneY + (p.lane ?? 0);
	return { exitX, entryX, y1, y2, vOut, vIn, laneY };
};

const linksOf = (plans: ReturnType<typeof plansOf>, ctx: RouteCtx): Link[] =>
	plans.map((p) => linkOf(p, geoOf(p, ctx)));

// The laid-out graph: boxes, ribbons with their pills, links, and the canvas size.
type Graph = {
	positions: Map<string, Box>;
	width: number;
	height: number;
	columns: Map<number, GraphNode[]>;
	links: Link[];
	trunks: Trunk[];
	ribbons: Ribbon[];
	pills: BoxPill[];
	loops: never[];
	rank: Map<string, number>;
};

// The placed boxes, the folded ribbons and the routed links for one set of
// columns and plans.
const routeAll = (scene: {
	nodes: readonly GraphNode[];
	columns: Map<number, GraphNode[]>;
	plans: ReturnType<typeof plansOf>;
	kindOrder: readonly string[];
	loopsOf: (id: string) => number;
	centre?: string | null;
}): {
	positions: Map<string, Box>;
	links: Link[];
	trunks: Trunk[];
	ribbons: Ribbon[];
	pills: BoxPill[];
	band: number;
	top: number;
	gap: number;
	margin: number;
	bottomSpace: number;
} => {
	const { nodes, columns, plans, kindOrder, loopsOf, centre } = scene;
	const { above, below } = assignLanes(plans);
	const cells = cellsOf(plans, kindOrder);
	const folded = [...cells.values()].flat();
	// The strip holds two pill columns (one at each end) and a lane each; the
	// outer columns keep the same room so their own pills are never clipped.
	const gap = Math.max(COL.gapX, ribbonGapOf(folded));
	const margin = Math.max(10, ribbonMarginOf(folded));
	const { topSpace, bottomSpace } = bandSpace(above, below);
	// A pill column is centred on its box, so the first row keeps half of the
	// tallest column of room above it.
	const air = Math.max(0, pillBlockOf(folded) / 2 - COL.row / 2 + 8);
	const heightOf = heightMaker(nodes, plans, loopsOf);
	const hinted = nodes.some((n) => n.column != null);
	const { positions, band, top } = positionsOf(columns, heightOf, gap, topSpace + air, hinted, margin);
	const { ribbons, portY } = placeRibbons(cells, positions);
	const pills = boxPillsOf(ribbons, positions, kindOrder, centre ?? null);
	const { out, in: inn } = lanesOf(plans, positions, gap);
	let links = linksOf(plans, { positions, portY, out, in: inn, bottomLaneY: top + band + PAD });
	// With a central box the canvas is a TREE, not a web: one trunk per (side,
	// kind) off the centre's own port, one branch per target, and one pill per
	// kind on the centre — the targets stay bare.
	let trunks: Trunk[] = [];
	if (centre && positions.has(centre)) {
		const cb = positions.get(centre) ?? { x: 0, y: 0, w: 0, h: 0 };
		const laneOf = (side: "left" | "right", kind: string): number | undefined =>
			out.get(ribbonKey(centre, side, kind)) ?? inn.get(ribbonKey(centre, side, kind));
		const portOfKind = (id: string, side: "left" | "right", kind: string, edge: GraphEdge): number => {
			const own = ribbons.find((r) => r.box === id && r.side === side && r.kind === kind);
			return own ? own.y : portY(id, side, edge);
		};
		// The centre's pill column lives in the same strip as its lanes: the trunk
		// keeps clear of it, or the kind's own label would sit on its own wire.
		const pillEdge = (side: "left" | "right"): number | null => {
			const mine = pills.filter((p) => p.box === centre);
			const onSide = mine.filter((p) => (side === "right" ? p.rect.x >= cb.x + cb.w : p.rect.x + p.rect.w <= cb.x));
			if (!onSide.length) return null;
			const xs = onSide.map((p) => (side === "right" ? p.rect.x + p.rect.w : p.rect.x));
			return side === "right" ? Math.max(...xs) + 10 : Math.min(...xs) - 10;
		};
		// One trunk per kind, each on its own x: kinds stack OUTWARD from the pill
		// column (or take their ribbon lane when the column is not on that side),
		// so six kinds read as six wires instead of one shared vertical.
		const laneXOf = new Map<string, number>();
		const laneX = (id: string, side: "left" | "right", kind: string, _edge: GraphEdge): number => {
			const key = `${side}|${kind}`;
			const known = laneXOf.get(key);
			if (known !== undefined) return known;
			const hit = laneOf(side, kind);
			const clear = pillEdge(side);
			const box = positions.get(id) ?? { x: 0, y: 0, w: 0, h: 0 };
			let x: number;
			if (clear !== null) {
				const n = [...laneXOf.keys()].filter((k) => k.startsWith(`${side}|`)).length;
				x = side === "right" ? clear + n * 14 : clear - n * 14;
			} else if (hit !== undefined) {
				x = hit;
			} else {
				const n = [...laneXOf.keys()].filter((k) => k.startsWith(`${side}|`)).length;
				x = side === "right" ? box.x + box.w + 12 + n * 6 : box.x - 12 - n * 6;
			}
			laneXOf.set(key, x);
			return x;
		};
		const tree = treeOf(plans, { centre, positions, portY, portOfKind, laneX });
		links = tree.branches;
		trunks = tree.trunks;
	}
	return { positions, links, trunks, ribbons, pills, band, top, gap, margin, bottomSpace: bottomSpace + air };
};

const buildGraph = (
	nodes: readonly GraphNode[],
	edges: readonly GraphEdge[],
	options: { loopsOf?: (id: string) => number; kindOrder?: readonly string[]; centre?: string | null } = {},
): Graph => {
	// The FA report sends an observed relation and a declared-only hint about the
	// same pair as two edges: one wire each, never two parallel ones.
	const wires = foldEdges(edges);
	const { columns, rank } = columnsOf(nodes, wires);
	const plans = plansOf(nodes, wires, rank);
	const { positions, links, trunks, ribbons, pills, band, top, gap, margin, bottomSpace } = routeAll({
		nodes,
		columns,
		plans,
		kindOrder: options.kindOrder ?? [],
		loopsOf: options.loopsOf ?? (() => 0),
		centre: options.centre ?? null,
	});

	const width = margin * 2 + (Math.max(...[...columns.keys()], 0) + 1) * (COL.width + gap) - gap;
	const height = top + band + bottomSpace;

	return { positions, width, height, columns, links, trunks, ribbons, pills, loops: [], rank };
};

// Nodes worth drawing: everything touched by an edge, plus the focus and its
// neighbours (so selecting a node never leaves it stranded), plus the boxes the
// caller asked to keep (`keep`) — a finding about one node draws that node with
// no arrow at all, and an edge-only rule left the canvas empty.
// The focus and its neighbours: selecting a node never leaves it stranded.
const withNeighbours = (keep: Set<string>, focus: string, edges: readonly GraphEdge[]): Set<string> => {
	keep.add(focus);
	for (const e of edges) {
		if (e.from === focus) keep.add(e.to);
		if (e.to === focus) keep.add(e.from);
	}
	return keep;
};

const visibleIds = (ask: {
	edges: readonly GraphEdge[];
	focus: string | null;
	showAll: boolean;
	nodes: readonly GraphNode[];
	keep?: string[];
}): Set<string> => {
	const { edges, focus, showAll, nodes, keep: wanted = [] } = ask;
	if (showAll) return new Set(nodes.map((n) => n.id));
	const keep = new Set(wanted ?? []);
	for (const e of edges) {
		if (!e.from || !e.to) continue;
		keep.add(e.from);
		keep.add(e.to);
	}
	return focus ? withNeighbours(keep, focus, edges) : keep;
};

export { buildGraph, visibleIds };
export type { Graph };
