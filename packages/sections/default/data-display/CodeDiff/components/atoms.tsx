import type { ReactElement, ReactNode } from "react";
import { Bar, ChipButton, Dot, LegendRow } from "./styles.js";

// Small reusable atoms: typography, chip, toolbar, legend. No feature logic.

/** A toggle chip: a pill button whose palette reflects its `on` state. */
export const Chip = ({ on, onClick, children, title }: { on?: boolean; onClick?: () => void; children: ReactNode; title?: string }): ReactElement => (
	<ChipButton type="button" $on={on} onClick={onClick} title={title}>
		{children}
	</ChipButton>
);

/** A toolbar strip: wraps a row's action children on the panel surface. */
export const Toolbar = ({ children }: { children: ReactNode }): ReactElement => <Bar data-toolbar>{children}</Bar>;

/** A legend generated from the theme's semantic keys — it can never disagree
 *  with what the board paints, because both read the same theme. */
export function Legend({ entries }: { entries: readonly { key: string; label: string; color: string }[] }): ReactElement {
	return (
		<LegendRow data-legend>
			{entries.map((entry) => (
				<span key={entry.key}>
					<Dot $c={entry.color} />
					{entry.label}
				</span>
			))}
		</LegendRow>
	);
}
