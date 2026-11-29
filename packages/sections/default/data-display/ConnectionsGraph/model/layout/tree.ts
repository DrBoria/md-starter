// THE TREE. One relation kind leaving the central box is ONE trunk off its port,
// with one short horizontal branch per box it reaches — not N parallel wires
// between the same two columns. The reader follows `typeImport` down one
// vertical line and reads where it lands, instead of untangling five banners
// that all cross the same strip.
//
// The trunk is drawn once per (side, kind) and starts at the centre's own ribbon
// port (the same y `ribbons.ts` placed for it), so a kind's wire is exactly the
// wire its pill sits on. Branch direction is the pair's direction: an arrow
// pointing INTO the centre puts its head at the trunk's base, on the centre port.

import type { Plan } from "./routing";
import type { Box, GraphEdge, Link, Point } from "./types";

/** One vertical trunk: a kind's whole reach on one side of the centre. */
export interface Trunk {
	/** The central box it grows out of. */
	box: string;
	side: "left" | "right";
	kind: string;
	/** The trunk's x (the centre's ribbon lane). */
	x: number;
	/** Where it starts/ends: the centre's port, then the farthest branch. */
	baseY: number;
	topY: number;
	bottomY: number;
	/** The branches it carries. */
	count: number;
	/** Of those, the instances the architecture refuses. */
	refused: number;
	/** The vertical path, drawn once (no arrowhead: it starts at the box's port). */
	path: string;
	/** The short horizontal stub from the box's edge to the trunk's x, at the port. */
	stub: string;
	/** Some branch points INTO the centre: its arrowhead sits on the centre port. */
	inward: boolean;
	/** At least one branch is not a refusal (a refusal is a number, not a wire). */
	solid: boolean;
	/** Every drawn branch is declared-only: the trunk is dotted like them. */
	dotted: boolean;
}

export type Branch = Link & {
	/** This pair runs target → centre: its arrowhead is on the trunk's base. */
	inward: boolean;
};

type Ctx = {
	centre: string;
	positions: Map<string, Box>;
	/** A box's port y for one arrow's (side, kind) ribbon — `ribbons.ts` placed it. */
	portY: (id: string, side: "left" | "right", edge: GraphEdge) => number;
	/** The y of the centre's ribbon for a (side, kind). */
	portOfKind: (id: string, side: "left" | "right", kind: string, edge: GraphEdge) => number;
	/** The x of the centre's lane for a (side, kind). */
	laneX: (id: string, side: "left" | "right", kind: string, edge: GraphEdge) => number;
};

const path = (points: Point[]): string => `M${points[0][0]},${points[0][1]} H${points[1][0]}`;

/**
 * The centre's tree: one trunk per (side, kind) and one branch per (centre,
 * target, kind). Pairs that do not touch the centre have no tree to hang on and
 * are left out — this view answers "where does this box's relation go", not the
 * full web.
 */
export const treeOf = (plans: readonly Plan[], ctx: Ctx): { trunks: Trunk[]; branches: Branch[] } => {
	const { centre, positions } = ctx;
	const cb = positions.get(centre);
	if (!cb) return { trunks: [], branches: [] };
	const groups = new Map<string, { side: "left" | "right"; kind: string; branches: Branch[] }>();
	for (const p of plans) {
		const edge = p.edge;
		const other = edge.from === centre ? edge.to : edge.to === centre ? edge.from : null;
		if (other === null || other === centre) continue;
		const ob = positions.get(other);
		if (!ob) continue;
		const side: "left" | "right" = ob.x + ob.w / 2 >= cb.x + cb.w / 2 ? "right" : "left";
		const facing: "left" | "right" = side === "right" ? "left" : "right";
		const y = ctx.portY(other, facing, edge);
		const x = ctx.laneX(centre, side, edge.kind, edge);
		const tx = side === "right" ? ob.x : ob.x + ob.w;
		const points: Point[] = [
			[x, y],
			[tx, y],
		];
		const branch: Branch = { edge, kind: side, points, path: path(points), inward: edge.to === centre };
		const key = `${side}|${edge.kind}`;
		const group = groups.get(key) ?? { side, kind: edge.kind, branches: [] };
		groups.set(key, group);
		group.branches.push(branch);
	}
	const trunks: Trunk[] = [];
	const branches: Branch[] = [];
	for (const group of groups.values()) {
		const { side, kind } = group;
		const port = ctx.portOfKind(centre, side, kind, group.branches[0].edge);
		// The trunk's port is ON the box: a stub leaves the edge at the port and the
		// vertical run starts there — a line never begins in mid-air above a box.
		const baseY = Math.min(Math.max(port, cb.y + 8), cb.y + cb.h - 8);
		const x = group.branches[0].points[0][0];
		const edgeX = side === "right" ? cb.x + cb.w : cb.x;
		const ys = group.branches.map((b) => b.points[0][1]);
		const topY = Math.min(baseY, ...ys);
		const bottomY = Math.max(baseY, ...ys);
		const refused = group.branches.reduce((sum, b) => sum + (b.edge.refused ?? (b.edge.broken === true ? (b.edge.count ?? 1) : 0)), 0);
		trunks.push({
			box: centre,
			side,
			kind,
			x,
			baseY,
			topY,
			bottomY,
			count: group.branches.reduce((sum, b) => sum + (b.edge.count ?? 1), 0),
			refused,
			path: `M${x},${baseY} V${bottomY}${topY < baseY ? ` M${x},${baseY} V${topY}` : ""}`,
			stub: `M${edgeX},${baseY} H${x}`,
			inward: group.branches.some((b) => b.inward),
			solid: group.branches.some((b) => b.edge.broken !== true),
			dotted: group.branches.filter((b) => b.edge.broken !== true).every((b) => b.edge.muted === true),
		});
		branches.push(...group.branches);
	}
	trunks.sort((a, b) => a.side.localeCompare(b.side) || a.kind.localeCompare(b.kind));
	return { trunks, branches };
};
