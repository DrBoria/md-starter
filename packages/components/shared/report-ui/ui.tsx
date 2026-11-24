import React from "react";

import {
	BadgeBox,
	EmptyBox,
	SearchInput,
	StatCell,
	StatGrid,
	StatLabel,
	StatValue,
} from "./ui.styles";

// The small vocabulary every report screen shares: a panel, a badge, a stat
// cell, a search box, an empty state. Keeping it here means a new screen is a
// layout, not a second design. The style blocks live in `ui.styles.ts`, so this
// file is markup only, and every colour/spacing fact comes from the nearest
// `@md` contract zone theme — never a local palette.

/** A small colour pill naming a signal, a count or a status; `color` tints it. */
export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
	color?: string;
	nowrap?: boolean;
};

export const Badge = ({ children, color, nowrap, ...rest }: BadgeProps) => (
	<BadgeBox $color={color} $nowrap={nowrap} {...rest}>
		{children}
	</BadgeBox>
);

/** A centred placeholder shown when a list or search has no rows to draw. */
export const Empty = ({ children }: { children?: React.ReactNode }) => (
	<EmptyBox>{children}</EmptyBox>
);

/** The filter box for a screen: calls `onChange` with the typed value. */
export type SearchBoxProps = {
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
};

export const SearchBox = ({
	value,
	onChange,
	placeholder = "Filter…",
}: SearchBoxProps) => (
	<SearchInput
		value={value}
		onChange={(e) => onChange(e.target.value)}
		placeholder={placeholder}
		aria-label={placeholder}
	/>
);

/** One labelled number in a stat strip; `color` overrides the default tone. */
export type StatProps = {
	label: React.ReactNode;
	value: React.ReactNode;
	color?: string;
};

export const Stat = ({ label, value, color }: StatProps) => (
	<StatCell>
		<StatValue $color={color}>{value}</StatValue>
		<StatLabel>{label}</StatLabel>
	</StatCell>
);

/** A grid that lays stat cells out across the available width. */
export const Stats = ({ children }: { children?: React.ReactNode }) => (
	<StatGrid>{children}</StatGrid>
);
