// THE DRAWING: the SVG with its markers, arrows, ribbon pills and boxes. It
// receives ONE `scene` object (so its signature is not a pipe of forwarded
// props) and renders the arrows, the pills and the boxes from it.

import type { ReactElement, ReactNode } from "react";
import { GraphSvg } from "./styles";
import { NodeBox } from "./NodeBox";
import { Edge, ArrowDefs } from "./EdgeLayer";
import { RibbonPills } from "./RibbonPills";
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
	pills: BoxPill[];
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
	setPlacesFor: (id: string | null) => void;
	renderNodeExtra?: (node: GraphNode, box: Box) => ReactNode;
}

// A kind the reader may point at: an arrow's merged kinds count as its kind.
const ofKind = (edge: GraphEdge, kind: string): boolean => (edge.kinds ?? [edge.kind]).includes(kind) || edge.kind === kind;

// Which arrows are lit: every arrow of the pill under the pointer, the arrow
// under the pointer, or every arrow of a kind the filter is pointing at.
const litOf = (
	edge: GraphEdge,
	hover: GraphEdge | null,
	hoverRibbon: BoxPill | null,
	focusKind: string | null | undefined,
): boolean => {
	if (hoverRibbon) return seatsOfPill(hoverRibbon).some((s) => s.edge === edge);
	if (hover) return hover === edge;
	if (focusKind) return ofKind(edge, focusKind);
	return false;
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
		pills,
		colors,
		fontFamily,
		vertices,
		setHover,
		setHoverRibbon,
		setPlacesFor,
		renderNodeExtra,
	} = scene;
	const svgHeight = `${Math.max(growOnWide ? height * 2 : height, 260)}px`;
	// A ribbon or a chip is being pointed at: everything the reader is NOT looking
	// at steps back to a hairline, so one kind of relation reads as one wire.
	// Refused arrows stay off the canvas until their own kind is pointed at —
	// the pill already says how many there are.
	const dimmed = hoverRibbon !== null || Boolean(focusKind);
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
				{links.map((link, i) => {
					const active = litOf(link.edge, hover, hoverRibbon, focusKind);
					if (link.edge.broken === true && !active) return null;
					return (
						<Edge
							key={`l${i}`}
							link={link}
							colorOf={vertices.colorOf}
							brokenColor={vertices.broken}
							active={active}
							dimmed={dimmed && !active}
							onHover={setHover}
						/>
					);
				})}
				<RibbonPills
					pills={pills}
					colorOf={vertices.colorOf}
					brokenColor={vertices.broken}
					bg={vertices.panel}
					fontFamily={fontFamily}
					lit={(pill) =>
						(hoverRibbon !== null && hoverRibbon.box === pill.box && hoverRibbon.kind === pill.kind) ||
						(Boolean(focusKind) && pill.kind === focusKind)
					}
					onHover={setHoverRibbon}
				/>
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
