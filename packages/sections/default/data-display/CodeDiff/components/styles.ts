import styled from "styled-components";

// The atoms' and actions' paint, kept beside their components. Every block reads
// the board's feature theme (`p.theme.mono|panel|edge|text|dim`) — never a raw
// value — so the atoms follow whichever theme the section derives.

/** Typography glyph: mono text sized from the board theme, dimmed on demand. */
export const Typography = styled.span<{ $dim?: boolean; $size?: number }>`
	font-family: ${(p) => p.theme.mono};
	font-size: ${(p) => p.$size ?? 11}px;
	color: ${(p) => (p.$dim === true ? p.theme.dim : p.theme.text)};
`;

/** Chip surface: a rounded pill whose border/fill invert when it is `on`. */
export const ChipButton = styled.button<{ $on?: boolean }>`
	padding: 1px 9px;
	border-radius: 999px;
	border: 1px solid ${(p) => (p.$on === true ? p.theme.text : p.theme.edge)};
	background: ${(p) => (p.$on === true ? p.theme.panel : "transparent")};
	color: ${(p) => (p.$on === true ? p.theme.text : p.theme.dim)};
	font: 10.5px/16px ${(p) => p.theme.mono};
	cursor: pointer;
	&:hover { border-color: ${(p) => p.theme.text}; }
`;

/** Toolbar strip: the wrapping panel that hosts a row's actions. */
export const Bar = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	padding: 6px 8px;
	border-bottom: 1px solid ${(p) => p.theme.edge};
	background: ${(p) => p.theme.panel};
	font-family: ${(p) => p.theme.mono};
	font-size: 11px;
`;

/** Legend row: a panel strip listing the theme's semantic keys. */
export const LegendRow = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: 14px;
	align-items: center;
	padding: 5px 8px;
	border-bottom: 1px solid ${(p) => p.theme.edge};
	background: ${(p) => p.theme.panel};
	font: 11px ${(p) => p.theme.mono};
	color: ${(p) => p.theme.dim};
`;

/** Legend dot: the colour swatch beside a semantic key, painted from the key. */
export const Dot = styled.span<{ $c: string }>`
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: ${(p) => p.$c};
	display: inline-block;
	margin-right: 5px;
`;

/** Icon action: the WebStorm-style glyph button that sits inside an element. */
export const IconButton = styled.button`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 18px;
	height: 16px;
	padding: 0 3px;
	border: 1px solid ${(p) => p.theme.edge};
	border-radius: 3px;
	background: ${(p) => p.theme.panel};
	color: ${(p) => p.theme.text};
	font: 10px/1 ${(p) => p.theme.mono};
	cursor: pointer;
	&:hover { background: ${(p) => p.theme.edge}; }
	&:disabled { opacity: 0.4; cursor: default; }
`;

/** Text action: a tooltip-only label above an element, faded until hover. */
export const TextButton = styled.button<{ $hover: boolean }>`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 16px;
	height: 16px;
	padding: 0;
	border: 0;
	border-radius: 3px;
	background: transparent;
	color: ${(p) => p.theme.dim};
	font: 10px/1 ${(p) => p.theme.mono};
	cursor: pointer;
	opacity: ${(p) => (p.$hover ? 0 : 1)};
	transition: opacity 90ms ease;
	/* The label is tooltip-only: a wide text chip in the gutter would spill
	   over the code it is supposed to leave alone. */
	& > span { display: none; }
	&:hover { color: ${(p) => p.theme.text}; background: ${(p) => p.theme.edge}; }
	[data-actions-host]:hover & { opacity: 1; }
	&:disabled { opacity: 0.3; cursor: default; }
`;
