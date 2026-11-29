// THE ARROWS of the graph: one path per link, its arrowhead marker, and a wide
// invisible hit path for hovering. The LABELS are not here: one kind leaving one
// box is one RIBBON, and a ribbon carries exactly one pill beside its box (see
// `RibbonPills`) — an arrow never wears its own. A finding relation is the
// finding itself: highlighted and dashed. Colours come from the resolved
// kind→tone map (a prop), never from a hardcoded table.

import type { ReactElement } from "react";
import type { Link } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// The wire's stroke: the calm canvas is one hairline at a third opacity, so the
// shape of the flow reads and nothing shouts; the kind (or ribbon) the reader
// points at comes forward, everything else fades further into the background.
const strokeOf = (broken: boolean, active: boolean, dimmed: boolean): { width: number; opacity: number } => {
	if (active) return { width: broken ? 2.6 : 2, opacity: 1 };
	if (dimmed) return { width: 1, opacity: 0.1 };
	return { width: 1, opacity: 0.35 };
};

// The dash of the wire: a refusal keeps its long dash, a pair the architecture
// only declares (never once observed) its short one; an observed pair is solid.
const dashOf = (broken: boolean, muted: boolean): string | undefined => {
	if (broken) return "7 5";
	return muted ? "3 3" : undefined;
};

type EdgeProps = {
	link: Link;
	colorOf: (kind: string) => string;
	brokenColor: string;
	/** This arrow is in the ribbon (or the edge) the reader is looking at. */
	active: boolean;
	/** Something else is being looked at: this wire steps back. */
	dimmed: boolean;
	onHover: (edge: Link["edge"] | null) => void;
};

// One arrow: its wire and its hit path.
const Edge = ({ link, colorOf, brokenColor, active, dimmed, onHover }: EdgeProps): ReactElement => {
	const { edge, path } = link;
	const broken = edge.broken === true;
	const color = broken ? brokenColor : colorOf(edge.kind);
	const stroke = strokeOf(broken, active, dimmed);
	return (
		<g data-edge={edge.from + "->" + edge.to} onMouseEnter={() => onHover(edge)} onMouseLeave={() => onHover(null)}>
			<path
				d={path}
				fill="none"
				stroke={color}
				strokeWidth={stroke.width}
				strokeOpacity={stroke.opacity}
				strokeDasharray={dashOf(broken, edge.muted === true)}
				markerEnd={`url(#cg-arrow-${broken ? "broken" : edge.kind})`}
			/>
			<path d={path} fill="none" stroke="transparent" strokeWidth={14} />
		</g>
	);
};

// The arrowhead markers: one per kind colour, plus the broken one.
const ArrowDefs = ({ colors, broken }: { colors: Readonly<Record<string, string>>; broken: string }): ReactElement => (
	<defs>
		<marker
			id="cg-arrow-broken"
			viewBox="0 0 10 10"
			refX="9"
			refY="5"
			markerWidth="7"
			markerHeight="7"
			orient="auto-start-reverse"
		>
			<path d="M 0 0 L 10 5 L 0 10 z" fill={broken} />
		</marker>
		{Object.entries(colors).map(([kind, color]) => (
			<marker
				key={kind}
				id={`cg-arrow-${kind}`}
				viewBox="0 0 10 10"
				refX="9"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
			</marker>
		))}
	</defs>
);

export { Edge, ArrowDefs };
export type { EdgeProps };
