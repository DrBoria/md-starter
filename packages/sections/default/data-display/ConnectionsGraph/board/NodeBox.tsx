// ONE BOX of the graph: its rectangle, its title, its listed lines (or its one
// description line), its count, and its self-relation badges. Every y comes from
// `textFlow` — the same arithmetic the layout uses to size the box — so a badge
// never lands on a line. It knows only the generic node fields and renders its
// SVG primitives directly; a consumer's extra decoration arrives through the
// `renderExtra` slot, so the core needs no application shapes.

import type { ReactElement, ReactNode } from "react";
import { budgetOf, textFlow } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";
import type {
	GraphNode,
	Box,
	BoxTone,
	Loop,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";
import type { NodeColors } from "./theme.js";

// Monospace advances ~0.6em per character; clip rather than overflow the box. A
// single line that still does not fit its ONE slot is cut at the last whole
// word/path segment that fits, so the reader keeps a readable prefix and `…`,
// never half a name. WIDE text is wrapped (`textFlow`), not clipped.
const fit = (text: string | null | undefined, size = 10.5, reserved = 0): string => {
	const budget = budgetOf(size, reserved);
	const s = String(text ?? "");
	if (s.length <= budget) return s;
	const room = budget - 1;
	const cut = s.slice(0, room);
	const at = Math.max(cut.lastIndexOf("/"), cut.lastIndexOf("\\"), cut.lastIndexOf(" "));
	return at > 0 ? `${cut.slice(0, at)}…` : `${cut.slice(0, room - 1)}…`;
};

// The box's palette: a caller-chosen verdict paint wins, then the active wash,
// then the resting pair.
const toneOf = (colors: NodeColors, active: boolean, tone?: BoxTone): { fill: string; stroke: string } =>
	tone
		? { fill: tone.fill, stroke: tone.stroke }
		: active
			? { fill: colors.activeFill, stroke: colors.activeStroke }
			: { fill: colors.fill, stroke: colors.stroke };

// The rectangle's border: a caller's outline override wins, then an active box
// thick, a dashed (empty) box dashed.
const borderOf = (
	active: boolean,
	dashed: boolean | undefined,
	tone?: BoxTone,
): { width: number; dash: string | undefined } => {
	if (tone && (tone.borderWidth != null || tone.borderDash != null))
		return { width: tone.borderWidth ?? 1, dash: tone.borderDash };
	if (dashed) return { width: active ? 2 : 1, dash: "5 4" };
	return { width: active ? 2 : 1, dash: undefined };
};

type NodeBoxProps = {
	box: Box;
	node: GraphNode;
	active: boolean;
	colors: NodeColors;
	fontFamily: string;
	dashed?: boolean;
	loops?: Loop[];
	onClick?: () => void;
	onMore?: (id: string) => void;
	renderExtra?: (node: GraphNode, box: Box) => ReactNode;
};

const NodeBox = ({
	box,
	node,
	active,
	colors,
	fontFamily,
	onClick,
	onMore,
	dashed,
	loops = [],
	renderExtra,
}: NodeBoxProps): ReactElement => {
	const title = node.label;
	const lines = (node.lines ?? []).filter((p) => p !== title);
	const label = node.badge ?? node.detail ?? null;
	const flow = textFlow({ ...node, lines }, loops.length, label);
	// A box is often taller than its text (it grows for the arrows leaving it),
	// so the block is centred: equal space above and below.
	const dy = Math.max(0, Math.round((box.h - flow.height) / 2));
	const ty = (offset: number): number => box.y + offset + dy;
	const tone = toneOf(colors, active, node.tone);
	const border = borderOf(active, dashed, node.tone);
	const reserved = node.count ? 26 : 0;

	return (
		<g data-node={node.id} onClick={onClick} style={{ cursor: onClick ? "pointer" : "default" }}>
			<rect
				x={box.x}
				y={box.y}
				width={box.w}
				height={box.h}
				rx={9}
				fill={tone.fill}
				stroke={tone.stroke}
				strokeWidth={border.width}
				strokeDasharray={border.dash}
			/>
			<title>{label ? `${title} — ${label}` : title}</title>
			{flow.nameLines.map((line, i) => (
				<text
					key={`name-${i}`}
					x={box.x + 10}
					y={ty(flow.nameYs[i])}
					fill="#d7dee8"
					fontSize="10.5"
					fontWeight="600"
					fontFamily={fontFamily}
				>
					{line}
				</text>
			))}
			{lines.slice(0, 3).map((line, i) => (
				<text key={line} x={box.x + 10} y={ty(flow.lineYs[i])} fill="#8b9bb4" fontSize="8.5" fontFamily={fontFamily}>
					{fit(line, 8.5, reserved)}
				</text>
			))}
			{lines.length > 3 ? (
				<text
					x={box.x + 10}
					y={ty(flow.overflowY ?? 0)}
					fill="#6ea8fe"
					fontSize="8.5"
					fontFamily={fontFamily}
					style={{ cursor: "pointer", textDecoration: "underline" }}
					onPointerDown={(event) => {
						event.stopPropagation();
					}}
					onClick={(event) => {
						event.stopPropagation();
						onMore?.(node.id);
					}}
				>
					+{lines.length - 3} more
				</text>
			) : null}
			{!lines.length && label ? (
				<text x={box.x + 10} y={ty(flow.labelY ?? 0)} fill="#6b7788" fontSize="9" fontFamily={fontFamily}>
					{fit(label, 9.5)}
				</text>
			) : null}
			{node.count ? (
				<text
					x={box.x + box.w - 9}
					y={box.y + 13}
					fill="#6b7788"
					fontSize="10"
					textAnchor="end"
					fontFamily={fontFamily}
				>
					{node.count}
				</text>
			) : null}
			{loops.map((l, i) => (
				<text key={l.kind} x={box.x + 10} y={ty(flow.badgeYs[i])} fill="#8b9bb4" fontSize="8.5" fontFamily={fontFamily}>
					↻ {l.kind}
					{l.who.length ? ` · ${l.who.join(", ")}` : ""}
				</text>
			))}
			{renderExtra ? renderExtra(node, box) : null}
		</g>
	);
};

export { NodeBox, fit };
export type { NodeBoxProps };
