// THE VERTICAL LANES. One lane per RIBBON, not per arrow: the arrows of one kind
// that leave one box share one wire, so a strip holds as many wires as there are
// KINDS, not as many as there are arrows. A lane lives in the EMPTY STRIP between
// two columns and nowhere else; the wires leaving a column keep to its near half
// and the wires entering the next column keep to the far half, so a `go` and a
// `come` never sit on the same x.

import type { Plan } from "./routing";
import type { Box } from "./types";

// One ribbon's claim on a strip: its lane key, the box edge it starts from, the
// way the strip lies, and the y of its box (lanes are ordered by it, so the
// wires of one strip cross as little as the edges already do).
type Slot = { key: string; dir: 1 | -1; strip: string; base: number; y: number; side: "out" | "in" };

// Every (box, side, kind) that needs a lane. The OUT ends of one column and the
// IN ends of the next column stand in the same strip, so both are keyed — but
// each in its own half.
const slotsOf = (plans: readonly Plan[], positions: Map<string, Box>): Slot[] => {
	const slots: Slot[] = [];
	const seen = new Set<string>();
	const add = (slot: Slot): void => {
		if (seen.has(slot.key)) return;
		seen.add(slot.key);
		slots.push(slot);
	};
	for (const p of plans) {
		const a = positions.get(p.edge.from);
		const b = positions.get(p.edge.to);
		if (!a || !b) continue;
		const exitX = p.forward ? a.x + a.w : a.x;
		const entryX = p.forward ? b.x : b.x + b.w;
		add({
			key: `${p.edge.from}|${p.forward ? "right" : "left"}|${p.edge.kind}`,
			dir: p.forward ? 1 : -1,
			strip: `o|${Math.round(exitX)}`,
			base: exitX,
			y: a.y,
			side: "out",
		});
		add({
			key: `${p.edge.to}|${p.forward ? "left" : "right"}|${p.edge.kind}`,
			dir: p.forward ? -1 : 1,
			strip: `i|${Math.round(entryX)}`,
			base: entryX,
			y: b.y,
			side: "in",
		});
	}
	return slots;
};

// One lane per ribbon, spread evenly across the near half of its strip. The two
// directions keep their own maps: the same box can have an out- and an in-ribbon
// of the same kind, and they must not share a wire.
const lanesOf = (
	plans: readonly Plan[],
	positions: Map<string, Box>,
	gap: number,
): { out: Map<string, number>; in: Map<string, number> } => {
	const strips = new Map<string, Slot[]>();
	for (const s of slotsOf(plans, positions)) {
		const list = strips.get(s.strip) ?? [];
		strips.set(s.strip, list);
		list.push(s);
	}
	const margin = Math.min(14, gap * 0.15);
	const half = Math.max(gap / 2 - 4 - margin, 4);
	const out = new Map<string, number>();
	const inn = new Map<string, number>();
	for (const list of strips.values()) {
		const sorted = [...list].sort((a, b) => a.y - b.y || a.key.localeCompare(b.key));
		const step = half / (sorted.length + 1);
		sorted.forEach((s, i) => (s.side === "out" ? out : inn).set(s.key, s.base + s.dir * (margin + step * (i + 1))));
	}
	return { out, in: inn };
};

export { lanesOf };
