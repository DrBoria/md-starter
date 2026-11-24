import React from "react";
import { theme } from "@md-code/report-shared/theme";
import { BadgeBox, SearchInput, StatGrid, StatCell } from "./ui.styles";

// The small vocabulary every screen shares: a panel, a badge, a stat cell, a
// search box, an empty state. Keeping it here means a new screen is a layout,
// not a second design. The style blocks live in `ui.styles.ts`, so this file is
// markup only.
//
// The report is a standalone page shipped with the tool and still reads its own
// local `theme`; it moves onto the `@md` style contract in a later phase.

/** A small colour pill naming a signal, a count or a status; `color` tints it. */
export const Badge = ({ children, color, nowrap, ...rest }) => (
	<BadgeBox $color={color} $nowrap={nowrap} {...rest}>
		{children}
	</BadgeBox>
);

/** A centred placeholder shown when a list or search has no rows to draw. */
export const Empty = ({ children }) => <div style={{ padding: "28px 8px", textAlign: "center", color: theme.color.textFaint, fontSize: 13 }}>{children}</div>;

/** The filter box for a screen: calls `onChange` with the typed value. */
export const SearchBox = ({ value, onChange, placeholder = "Filter…" }) => <SearchInput value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />;

/** One labelled number in a stat strip; `color` overrides the default tone. */
export const Stat = ({ label, value, color }) => (
	<StatCell>
		<div style={{ fontSize: 21, fontWeight: 700, color: color ?? theme.color.text, lineHeight: 1.2 }}>{value}</div>
		<div style={{ fontSize: 11, color: theme.color.textDim, textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</div>
	</StatCell>
);

/** A grid that lays stat cells out across the available width. */
export const Stats = ({ children }) => <StatGrid>{children}</StatGrid>;
