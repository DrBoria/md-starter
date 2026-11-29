// THE DRAWING: the SVG with its markers, arrows, trunks and boxes. It receives
// ONE `scene` object (so its signature is not a pipe of forwarded props) and
// renders the arrows, the trunks and the boxes from it. The counts are not pills
// on the canvas: they are ROWS inside the selected box (see `NodeBox`).

import type { ReactElement, ReactNode } from "react";
import { GraphSvg } from "./styles";
import { NodeBox } from "./NodeBox";
import { Edge, ArrowDefs, TrunkLine } from "./EdgeLayer";
import type { useZoomPan } from "./useZoomPan";
import type { NodeColors } from "./theme";
import { seatsOfPill } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type {
	Box,
	BoxPill,
	GraphEdge,
	GraphNode,
	Link,
	Loop,
	Trunk,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// The SVG padding around the graph (graph units). Shared so the viewBox and the
// inner translate never drift.
export const PAD = { x: 20, y: 16 };

// Everything the drawing reads: the visible boxes, the layout, the zoom state,
// the resolved colours and the hover/places setters.
export interface DrawingScene {
	drawNodes: GraphNode[];
	loopKinds: Map<string, Loop[]>;
	zp: ReturnType<typeof useZoomPan>;
	full: boolean;
	hover: GraphEdge | null;
	hoverRibbon: BoxPill | null;
	focusKind?: string | null;
	focus: string | null;
	onFocus?: ((id: string | null) => void) | null;
	height: number;
	growOnWide: boolean;
	positions: Map<string, Box>;
	links: Link[];
	trunks: Trunk[];
	pills: BoxPill[];
	/** The per-kind count rows the selected box carries. */
	rows: Map<string, readonly { kind: string; text: string }[]>;
	colors: NodeColors;
	fontFamily: string;
	vertices: {
		colorOf: (kind: string) => string;
		broken: string;
		colors: Readonly<Record<string, string>>;
		via: string;
		panel: string;
	};
	setHover: (e: GraphEdge | null) => void;
	setHoverRibbon: (r: BoxPill | null) => void;
	/** Pointing at a wire, a trunk or a row lights its whole KIND. */
	setHoverKind: (kind: string | null) => void;
	setPlacesFor: (id: string | null) => void;
	renderNodeExtra?: (node: GraphNode, box: Box) => ReactNode;
}

// A kind the reader may point at: an arrow's merged kinds count as its kind.
const ofKind = (edge: GraphEdge, kind: string): boolean => (edge.kinds ?? [edge.kind]).includes(kind) || edge.kind === kind;

// The consumer's `all` chip: the one sentinel that means "the whole calm canvas".
export const ALL_KINDS = "all";

// How one wire looks right now: not drawn at all, the calm hairline, or lit.
// Every tree is on the canvas at rest in the calm hairline; the reader lights ONE
// kind by pointing at its chip, its pill or one of its wires, and the rest stay
// calm behind it. A REFUSED pair is never a wire of its own: its instances are
// the `✕` count on the centre's pill.
type Look = "skip" | "calm" | "active";

// The same question for a TRUNK: it is one kind's whole reach, so it keeps that
// kind's answer (lit when the kind is lit, gone otherwise).
const lookOfKind = (
	kind: string,
	broken: boolean,
	hover: GraphEdge | null,
	hoverRibbon: BoxPill | null,
	focusKind: string | null | undefined,
): Look => {
	if (broken) return "skip";
	if (focusKind && focusKind !== ALL_KINDS) return kind === focusKind ? "active" : "calm";
	if (hoverRibbon) return hoverRibbon.kind === kind ? "active" : "calm";
	if (hover) return ofKind(hover, kind) ? "active" : "calm";
	return "calm";
};

const lookOf = (
	edge: GraphEdge,
	hover: GraphEdge | null,
	hoverRibbon: BoxPill | null,
	focusKind: string | null | undefined,
): Look => {
	const broken = edge.broken === true;
	if (broken) return "skip";
	if (focusKind && focusKind !== ALL_KINDS) return ofKind(edge, focusKind) ? "active" : "calm";
	if (hoverRibbon) {
		if (edge.kind !== hoverRibbon.kind) return "calm";
		return seatsOfPill(hoverRibbon).some((s) => s.edge === edge) ? "active" : "calm";
	}
	if (hover) return hover === edge ? "active" : "calm";
	return "calm";
};

const Drawing = ({ scene }: { scene: DrawingScene }): ReactElement => {
	const {
		drawNodes,
		loopKinds,
		zp,
		full,
		hover,
		hoverRibbon,
		focusKind,
		focus,
		onFocus,
		height,
		growOnWide,
		positions,
		links,
		trunks,
		rows,
		colors,
		fontFamily,
		vertices,
		setHover,
		setHoverKind,
		setPlacesFor,
		renderNodeExtra,
	} = scene;
	const svgHeight = `${Math.max(growOnWide ? height * 2 : height, 260)}px`;
	return (
		<GraphSvg
			ref={zp.setSvgEl}
			$full={full}
			$height={svgHeight}
			viewBox={`${zp.zoom.x} ${zp.zoom.y} ${zp.fit.w / zp.zoom.s} ${zp.fit.h / zp.zoom.s}`}
			preserveAspectRatio="xMidYMid meet"
			onPointerDown={zp.onPointerDown}
			onPointerMove={zp.onPointerMove}
			onPointerUp={zp.onPointerUp}
			onPointerCancel={zp.onPointerUp}
		>
			<ArrowDefs colors={vertices.colors} broken={vertices.broken} />
			<g transform={`translate(${PAD.x},${PAD.y})`}>
				{trunks.map((t) => {
					const look = lookOfKind(t.kind, !t.solid, hover, hoverRibbon, focusKind);
					if (look === "skip") return null;
					return (
						<TrunkLine
							key={`t${t.side}|${t.kind}`}
							trunk={t}
							colorOf={vertices.colorOf}
							brokenColor={vertices.broken}
							active={look === "active"}
							onHoverKind={setHoverKind}
						/>
					);
				})}
				{links.map((link, i) => {
					const look = lookOf(link.edge, hover, hoverRibbon, focusKind);
					if (look === "skip") return null;
					return (
						<Edge
							key={`l${i}`}
							link={link}
							colorOf={vertices.colorOf}
							brokenColor={vertices.broken}
							active={look === "active"}
							onHover={setHover}
							onHoverKind={setHoverKind}
						/>
					);
				})}
				{drawNodes.map((n) => (
					<NodeBox
						key={n.id}
						box={positions.get(n.id) ?? { x: 0, y: 0, w: 0, h: 0 }}
						node={n}
						active={focus === n.id}
						colors={colors}
						fontFamily={fontFamily}
						dashed={n.dashed ?? !n.count}
						loops={loopKinds.get(n.id) ?? []}
						rows={rows.get(n.id)}
						colorOf={vertices.colorOf}
						onHoverRow={setHoverKind}
						onMore={setPlacesFor}
						onClick={onFocus ? () => onFocus(focus === n.id ? null : n.id) : undefined}
						renderExtra={renderNodeExtra}
					/>
				))}
			</g>
		</GraphSvg>
	);
};

export { Drawing };
