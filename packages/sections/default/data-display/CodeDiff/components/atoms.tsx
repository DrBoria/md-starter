import type { ReactElement, ReactNode } from "react";
import { Bar, ChipButton, Dot, LegendRow } from "./styles.js";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";
import { ATOM } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

// Small reusable atoms: typography, chip, toolbar, legend. No feature logic.

/**
 * Geometry knobs with no semantic theme home, fed to the styled components as
 * transient props (the `$rowHeight`/`$indent` pattern, README §4.4). The pill
 * radius stays 999px (NOT 50%, which would change the look).
 */
const CHIP_PAD_Y = ATOM.ChipPadY;
const CHIP_PAD_X = ATOM.ChipPadX;
const CHIP_RADIUS = ATOM.ChipRadius;
const CHIP_LINE_HEIGHT = ATOM.ChipLineHeight;
const BAR_GAP = ATOM.BarGap;
const BAR_PAD_Y = ATOM.BarPadY;
const BAR_PAD_X = ATOM.BarPadX;
const LEGEND_GAP = ATOM.LegendGap;
const LEGEND_PAD_Y = ATOM.LegendPadY;
const LEGEND_PAD_X = ATOM.LegendPadX;
const DOT_SIZE = ATOM.DotSize;
const DOT_MARGIN = ATOM.DotMargin;

/** A toggle chip: a pill button whose palette reflects its `on` state. */
export const Chip = ({
	on,
	onClick,
	children,
	title,
}: {
	on?: boolean;
	onClick?: () => void;
	children: ReactNode;
	title?: string;
}): ReactElement => {
	const { chrome, theme } = useBoard();
	return (
		<ChipButton
			type="button"
			$on={on}
			$padY={CHIP_PAD_Y}
			$padX={CHIP_PAD_X}
			$radius={CHIP_RADIUS}
			$lineHeight={CHIP_LINE_HEIGHT}
			$edge={chrome.edge}
			$ink={on === true ? theme.colors.sectionContent : chrome.dim}
			onClick={onClick}
			title={title}
		>
			{children}
		</ChipButton>
	);
};

/** A toolbar strip: wraps a row's action children on the panel surface. */
export const Toolbar = ({ children }: { children: ReactNode }): ReactElement => {
	const { chrome } = useBoard();
	return (
		<Bar data-toolbar $gap={BAR_GAP} $padY={BAR_PAD_Y} $padX={BAR_PAD_X} $edge={chrome.edge}>
			{children}
		</Bar>
	);
};

/** A legend generated from the theme's semantic keys — it can never disagree
 *  with what the board paints, because both read the same theme. */
export function Legend({
	entries,
}: {
	entries: readonly { key: string; label: string; color: string }[];
}): ReactElement {
	const { chrome } = useBoard();
	return (
		<LegendRow
			data-legend
			$gap={LEGEND_GAP}
			$padY={LEGEND_PAD_Y}
			$padX={LEGEND_PAD_X}
			$edge={chrome.edge}
			$ink={chrome.dim}
		>
			{entries.map((entry) => (
				<span key={entry.key}>
					<Dot $c={entry.color} $size={DOT_SIZE} $margin={DOT_MARGIN} />
					{entry.label}
				</span>
			))}
		</LegendRow>
	);
}
