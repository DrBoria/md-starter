import type { ReactElement, ReactNode } from "react";
import { Bar, ChipButton, Dot, LegendRow } from "./styles.js";

// Small reusable atoms: typography, chip, toolbar, legend. No feature logic.

/**
 * Geometry knobs with no semantic theme home, fed to the styled components as
 * transient props (the `$rowHeight`/`$indent` pattern, README §4.4). The pill
 * radius stays 999px (NOT 50%, which would change the look).
 */
const CHIP_PAD_Y = 1;
const CHIP_PAD_X = 9;
const CHIP_RADIUS = 999;
const CHIP_LINE_HEIGHT = 16;
const BAR_GAP = 6;
const BAR_PAD_Y = 6;
const BAR_PAD_X = 8;
const LEGEND_GAP = 14;
const LEGEND_PAD_Y = 5;
const LEGEND_PAD_X = 8;
const DOT_SIZE = 8;
const DOT_MARGIN = 5;

/** A toggle chip: a pill button whose palette reflects its `on` state. */
export const Chip = ({ on, onClick, children, title }: { on?: boolean; onClick?: () => void; children: ReactNode; title?: string }): ReactElement => (
	<ChipButton type="button" $on={on} $padY={CHIP_PAD_Y} $padX={CHIP_PAD_X} $radius={CHIP_RADIUS} $lineHeight={CHIP_LINE_HEIGHT} onClick={onClick} title={title}>
		{children}
	</ChipButton>
);

/** A toolbar strip: wraps a row's action children on the panel surface. */
export const Toolbar = ({ children }: { children: ReactNode }): ReactElement => <Bar data-toolbar $gap={BAR_GAP} $padY={BAR_PAD_Y} $padX={BAR_PAD_X}>{children}</Bar>;

/** A legend generated from the theme's semantic keys — it can never disagree
 *  with what the board paints, because both read the same theme. */
export function Legend({ entries }: { entries: readonly { key: string; label: string; color: string }[] }): ReactElement {
	return (
		<LegendRow data-legend $gap={LEGEND_GAP} $padY={LEGEND_PAD_Y} $padX={LEGEND_PAD_X}>
			{entries.map((entry) => (
				<span key={entry.key}>
					<Dot $c={entry.color} $size={DOT_SIZE} $margin={DOT_MARGIN} />
					{entry.label}
				</span>
			))}
		</LegendRow>
	);
}
