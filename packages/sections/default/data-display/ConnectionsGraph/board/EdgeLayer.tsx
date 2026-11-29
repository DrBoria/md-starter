// THE ARROWS of the graph: one path per link, its arrowhead marker, and a wide
// invisible hit path for hovering. The LABELS are not here: one kind leaving one
// box is one RIBBON, and a ribbon carries exactly one pill beside its box (see
// `RibbonPills`) — an arrow never wears its own. A finding relation is the
// finding itself: highlighted and dashed. Colours come from the resolved
// kind→tone map (a prop), never from a hardcoded table.

import type { ReactElement } from "react";
import type { Link, Trunk } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// The wire's stroke: nothing is on the canvas until the reader points at a kind
// (see `Drawing`), so a wire is either the calm hairline (`all`) or the one the
// kind/ribbon under the pointer lights — 2 px at full opacity, a refusal 2.6.
const strokeOf = (broken: boolean, active: boolean): { width: number; opacity: number } =>
	active ? { width: broken ? 2.6 : 2, opacity: 1 } : { width: 1, opacity: 0.35 };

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
	onHover: (edge: Link["edge"] | null) => void;
	/** Pointing at a wire lights its whole KIND, both sides of the tree. */
	onHoverKind?: (kind: string | null) => void;
};

// One arrow: its wire and its hit path. Pointing at it lights every wire of its
// kind (the reader asked "where does this one go", the answer is all of them).
const Edge = ({ link, colorOf, brokenColor, active, onHover, onHoverKind }: EdgeProps): ReactElement => {
	const { edge, path } = link;
	const broken = edge.broken === true;
	const color = broken ? brokenColor : colorOf(edge.kind);
	const stroke = strokeOf(broken, active);
	const enter = (): void => {
		onHover(edge);
		onHoverKind?.(edge.kind);
	};
	const leave = (): void => {
		onHover(null);
		onHoverKind?.(null);
	};
	return (
		<g
			data-edge={edge.from + "->" + edge.to}
			className={active ? "active" : undefined}
			onMouseEnter={enter}
			onMouseLeave={leave}
		>
			<path
				d={path}
				fill="none"
				stroke={color}
				strokeWidth={stroke.width}
				strokeOpacity={stroke.opacity}
				strokeDasharray={dashOf(broken, edge.muted === true)}
				markerEnd={link.inward ? undefined : `url(#cg-arrow-${broken ? "broken" : edge.kind}${active ? "" : "-dim"})`}
			/>
			{/* A 1 px hairline is impossible to hit: the transparent 14 px path above it takes the pointer. */}
			<path d={path} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
		</g>
	);
};

// One trunk: the kind's single vertical line off the centre's port. A pair that
// runs INTO the centre puts its arrowhead at the trunk's base, on that port.
const TrunkLine = ({
	trunk,
	colorOf,
	brokenColor,
	active,
	onHoverKind,
}: {
	trunk: Trunk;
	colorOf: (kind: string) => string;
	brokenColor: string;
	/** The reader is pointing at this kind: the trunk is lit. */
	active: boolean;
	/** Pointing at the trunk lights its whole kind: every branch, both sides. */
	onHoverKind?: (kind: string | null) => void;
}): ReactElement => {
	const broken = !trunk.solid;
	const color = broken ? brokenColor : colorOf(trunk.kind);
	const stroke = strokeOf(broken, active);
	const dash = trunk.dotted ? "3 3" : undefined;
	// The stub starts ON the box's edge: only a pair running INTO the centre wears
	// an arrowhead there, and it points into the box — never up into the void.
	const head = trunk.inward ? `url(#cg-arrow-${broken ? "broken" : trunk.kind}${active ? "" : "-dim"})` : undefined;
	return (
		<g
			data-trunk={`${trunk.box}|${trunk.side}|${trunk.kind}`}
			className={active ? "active" : undefined}
			onMouseEnter={() => onHoverKind?.(trunk.kind)}
			onMouseLeave={() => onHoverKind?.(null)}
		>
			<path
				d={trunk.stub}
				fill="none"
				stroke={color}
				strokeWidth={stroke.width}
				strokeOpacity={stroke.opacity}
				strokeDasharray={dash}
				markerStart={head}
			/>
			<path
				d={trunk.path}
				fill="none"
				stroke={color}
				strokeWidth={stroke.width}
				strokeOpacity={stroke.opacity}
				strokeDasharray={dash}
			/>
			<path d={trunk.path} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
			<path d={trunk.stub} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
		</g>
	);
};

// One arrowhead marker: the kind's colour, faded when its wire rests in the
// calm hairline so the head never outshouts its own line.
const Marker = ({ id, color, dim }: { id: string; color: string; dim: boolean }): ReactElement => (
	<marker
		id={id}
		viewBox="0 0 10 10"
		refX="9"
		refY="5"
		markerWidth="7"
		markerHeight="7"
		orient="auto-start-reverse"
	>
		<path d="M 0 0 L 10 5 L 0 10 z" fill={color} fillOpacity={dim ? 0.35 : 1} />
	</marker>
);

// The arrowhead markers: one per kind colour — lit and calm — plus the broken one.
const ArrowDefs = ({ colors, broken }: { colors: Readonly<Record<string, string>>; broken: string }): ReactElement => (
	<defs>
		<Marker id="cg-arrow-broken" color={broken} dim={false} />
		{Object.entries(colors).map(([kind, color]) => (
			<Marker key={kind} id={`cg-arrow-${kind}`} color={color} dim={false} />
		))}
		{Object.entries(colors).map(([kind, color]) => (
			<Marker key={`${kind}-dim`} id={`cg-arrow-${kind}-dim`} color={color} dim />
		))}
	</defs>
);

export { Edge, ArrowDefs, TrunkLine };
export type { EdgeProps };
