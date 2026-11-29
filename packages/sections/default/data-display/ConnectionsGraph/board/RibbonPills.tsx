// THE PILLS: ONE pill per kind on the CENTRE box — never on the wire, never one
// per arrow, never one per direction, never one on a target: `import ×117`
// covers everything of that kind at the selected entity, both ways. The other
// boxes carry no counts; the boxes the pill reaches are named under the drawing
// when the reader points at it (the section's ribbon line).

import type { ReactElement } from "react";
import { brokenOfPill, countOfPill, textOfPill } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { BoxPill } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

type RibbonPillsProps = {
	pills: readonly BoxPill[];
	colorOf: (kind: string) => string;
	brokenColor: string;
	bg: string;
	fontFamily: string;
	/** The pill (or kind) the reader is looking at. */
	lit?: (pill: BoxPill) => boolean;
	onHover: (pill: BoxPill | null) => void;
};

/** The identity of one pill — what a hover highlights and what a test can find. */
const ribbonId = (pill: BoxPill): string => `${pill.box}|${pill.kind}`;

// One pill: its box-relative rectangle from the layout, its text, its refused
// frame when the architecture refuses every instance the pill accounts for.
const RibbonPill = ({
	pill,
	colorOf,
	brokenColor,
	bg,
	fontFamily,
	active,
	onHover,
}: {
	pill: BoxPill;
	colorOf: (kind: string) => string;
	brokenColor: string;
	bg: string;
	fontFamily: string;
	active: boolean;
	onHover: (pill: BoxPill | null) => void;
}): ReactElement => {
	const { rect, kind } = pill;
	const refused = brokenOfPill(pill) > 0 && brokenOfPill(pill) >= countOfPill(pill);
	const color = refused ? brokenColor : colorOf(kind);
	return (
		<g
			data-ribbon={ribbonId(pill)}
			onMouseEnter={() => onHover(pill)}
			onMouseLeave={() => onHover(null)}
		>
			<rect
				x={rect.x}
				y={rect.y}
				width={rect.w}
				height={rect.h}
				rx={3}
				fill={bg}
				stroke={color}
				strokeOpacity={active ? 0.95 : 0.55}
			/>
			<text
				x={rect.x + rect.w / 2}
				y={rect.y + 9.5}
				fill={color}
				fontSize="9"
				textAnchor="middle"
				fontFamily={fontFamily}
			>
				{textOfPill(pill)}
			</text>
		</g>
	);
};

/** The centre box's pills, drawn after the wires and before the boxes. */
const RibbonPills = ({ pills, colorOf, brokenColor, bg, fontFamily, lit, onHover }: RibbonPillsProps): ReactElement => (
	<>
		{pills.map((pill) => (
			<RibbonPill
				key={ribbonId(pill)}
				pill={pill}
				colorOf={colorOf}
				brokenColor={brokenColor}
				bg={bg}
				fontFamily={fontFamily}
				active={lit ? lit(pill) : false}
				onHover={onHover}
			/>
		))}
	</>
);

export { RibbonPills, RibbonPill, ribbonId };
export type { RibbonPillsProps };
