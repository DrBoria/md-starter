// THE DRAWING: the SVG with its markers, arrows and boxes. It receives ONE
// `scene` object (so its signature is not a pipe of forwarded props) and renders
// the arrows and boxes from it.

import type { ReactElement, ReactNode } from "react";
import { GraphSvg } from "./styles.js";
import { NodeBox } from "./NodeBox.js";
import { Edge, ArrowDefs } from "./EdgeLayer.js";
import type { useZoomPan } from "./useZoomPan.js";
import type { NodeColors } from "./theme.js";
import type {
	Box,
	GraphEdge,
	GraphNode,
	Link,
	Loop,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";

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
	focus: string | null;
	onFocus?: ((id: string | null) => void) | null;
	height: number;
	growOnWide: boolean;
	positions: Map<string, Box>;
	links: Link[];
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
	setPlacesFor: (id: string | null) => void;
	renderNodeExtra?: (node: GraphNode, box: Box) => ReactNode;
}

const Drawing = ({ scene }: { scene: DrawingScene }): ReactElement => {
	const {
		drawNodes,
		loopKinds,
		zp,
		full,
		hover,
		focus,
		onFocus,
		height,
		growOnWide,
		positions,
		links,
		colors,
		fontFamily,
		vertices,
		setHover,
		setPlacesFor,
		renderNodeExtra,
	} = scene;
	const svgHeight = `${Math.max(growOnWide ? height * 2 : height, 260)}px`;
	const boxes = [...positions.values()];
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
				{links.map((link, i) => (
					<Edge
						key={`l${i}`}
						link={link}
						boxes={boxes}
						colorOf={vertices.colorOf}
						brokenColor={vertices.broken}
						viaColor={vertices.via}
						pillBg={vertices.panel}
						fontFamily={fontFamily}
						active={hover}
						onHover={setHover}
					/>
				))}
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
