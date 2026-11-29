// THE ARROWS of the graph: one path per link, with its label pill (placed by
// the layout, guaranteed off every box), its arrowhead marker, and a wide
// invisible hit path for hovering. A finding relation is the finding itself:
// highlighted, dashed, labelled with a cross. Colours come from the resolved
// kind→tone map (a prop), never from a hardcoded table. There is no wrapper
// component here — `Edge` renders its primitives directly.

import type { ReactElement } from "react";
import { edgeLines } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { Box, Link } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// The label lines of one edge: the kinds (crossed when broken), then the reach
// mechanisms in the `via` colour.
const linesOf = (
	edge: Link["edge"],
	broken: boolean,
	color: string,
	viaColor: string,
): { text: string; fill: string }[] => {
	const { kinds, via } = edgeLines(edge);
	return [
		...kinds.map((k) => ({ text: broken ? `✕ ${k}` : k, fill: color })),
		...via.map((v) => ({ text: v, fill: viaColor })),
	];
};

// A label ON a box is unreadable: whatever the layout decides, a pill whose
// rectangle touches a box is not drawn.
const overBoxOf = (
	spot: { lx: number; ly: number; pill: number; lineCount: number },
	boxes: readonly Box[],
): boolean => {
	const { lx, ly, pill, lineCount } = spot;
	return boxes.some(
		(b) =>
			lx - pill / 2 < b.x + b.w && lx + pill / 2 > b.x && ly - 8.5 < b.y + b.h && ly - 8.5 + lineCount * 11 + 2 > b.y,
	);
};

// The wire's stroke: a broken arrow is thick and fully opaque, a hovered one
// thick, a plain one thin and translucent, a DECLARED-but-never-observed one a
// faint dashed hint (the code does not do it, the config asks for it).
const strokeOf = (broken: boolean, isActive: boolean, muted: boolean): { width: number; opacity: number } => {
	if (broken) return { width: 3.2, opacity: 1 };
	if (isActive) return { width: 3, opacity: 1 };
	if (muted) return { width: 1.4, opacity: 0.45 };
	return { width: 1.7, opacity: 0.7 };
};

// The dash of the wire: the finding's long dash, the muted hint's short one.
const dashOf = (broken: boolean, muted: boolean): string | undefined => {
	if (broken) return "7 5";
	return muted ? "3 3" : undefined;
};

type EdgeProps = {
	link: Link;
	boxes: readonly Box[];
	colorOf: (kind: string) => string;
	brokenColor: string;
	viaColor: string;
	pillBg: string;
	fontFamily: string;
	active: Link["edge"] | null;
	onHover: (edge: Link["edge"] | null) => void;
};

// One arrow: its wire, its label pill (when it has a legal spot), its hit path.
const Edge = ({
	link,
	boxes,
	colorOf,
	brokenColor,
	viaColor,
	pillBg,
	fontFamily,
	active,
	onHover,
}: EdgeProps): ReactElement => {
	const { edge, path, lx, ly } = link;
	const broken = edge.broken === true;
	const muted = edge.muted === true;
	const color = broken ? brokenColor : colorOf(edge.kind);
	const stroke = strokeOf(broken, active === edge, muted);
	const lines = linesOf(edge, broken, color, viaColor);
	const pill = Math.max(...lines.map((l) => l.text.length * 5.4 + 10));
	const overBox = lx != null && overBoxOf({ lx, ly: ly ?? 0, pill, lineCount: lines.length }, boxes);
	return (
		<g data-edge={edge.from + "->" + edge.to} onMouseEnter={() => onHover(edge)} onMouseLeave={() => onHover(null)}>
			<path
				d={path}
				fill="none"
				stroke={color}
				strokeWidth={stroke.width}
				strokeOpacity={stroke.opacity}
				strokeDasharray={dashOf(broken, muted)}
				markerEnd={`url(#cg-arrow-${broken ? "broken" : edge.kind})`}
			/>
			{lx != null && !overBox ? (
				<>
					<rect
						x={lx - pill / 2}
						y={(ly ?? 0) - 8.5}
						width={pill}
						height={lines.length * 11 + 2}
						rx={3}
						fill={pillBg}
						stroke={color}
						strokeOpacity={broken ? 0.95 : 0.4}
					/>
					{lines.map((l, n) => (
						<text
							key={`${l.text}-${n}`}
							x={lx}
							y={(ly ?? 0) + n * 11}
							fill={l.fill}
							fontSize="9"
							textAnchor="middle"
							fontFamily={fontFamily}
						>
							{l.text}
						</text>
					))}
				</>
			) : null}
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
