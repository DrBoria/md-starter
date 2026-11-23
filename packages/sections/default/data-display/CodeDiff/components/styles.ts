import styled from "styled-components";

// The atoms' and actions' paint, kept beside their components. Every colour and
// every size reads the nearest `@md` contract theme (README §5). The handful of
// control dimensions the contract has no semantic home for (chip pill padding,
// dot size, icon box) arrive as transient props fed from JS constants in the
// component files (the `$rowHeight`/`$indent` pattern, README §4.4).

/** Typography glyph: mono text sized from the board theme, dimmed on demand. */
export const Typography = styled.span<{ $dim?: boolean; $size?: number }>`
	font-family: ${(p) => p.theme.font.family.text};
	font-size: ${(p) => p.$size ?? 11}px;
	color: ${(p) => (p.$dim === true ? (p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent) : p.theme.colors.sectionContent)};
`;

/** Chip surface: a rounded pill whose border/fill invert when it is `on`. */
export const ChipButton = styled.button<{ $on?: boolean; $padY: number; $padX: number; $radius: number; $lineHeight: number }>`
	padding: ${(p) => p.$padY}px ${(p) => p.$padX}px;
	border-radius: ${(p) => p.$radius}px;
	border: ${(p) => p.theme.border.size} solid ${(p) => (p.$on === true ? p.theme.colors.sectionContent : (p.theme.colors.status?.edge?.background ?? p.theme.colors.section))};
	background: ${(p) => (p.$on === true ? p.theme.colors.overlay : "transparent")};
	color: ${(p) => (p.$on === true ? p.theme.colors.sectionContent : (p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent))};
	font-size: ${(p) => p.theme.font.sizes.small};
	line-height: ${(p) => p.$lineHeight}px;
	font-family: ${(p) => p.theme.font.family.text};
	cursor: pointer;
	&:hover { border-color: ${(p) => p.theme.colors.sectionContent}; }
`;

/** Toolbar strip: the wrapping panel that hosts a row's actions. */
export const Bar = styled.div<{ $gap: number; $padY: number; $padX: number }>`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: ${(p) => p.$gap}px;
	padding: ${(p) => p.$padY}px ${(p) => p.$padX}px;
	border-bottom: ${(p) => p.theme.border.size} solid ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section};
	background: ${(p) => p.theme.colors.overlay};
	font-family: ${(p) => p.theme.font.family.text};
	font-size: ${(p) => p.theme.font.sizes.large};
`;

/** Legend row: a panel strip listing the theme's semantic keys. */
export const LegendRow = styled.div<{ $gap: number; $padY: number; $padX: number }>`
	display: flex;
	flex-wrap: wrap;
	gap: ${(p) => p.$gap}px;
	align-items: center;
	padding: ${(p) => p.$padY}px ${(p) => p.$padX}px;
	border-bottom: ${(p) => p.theme.border.size} solid ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section};
	background: ${(p) => p.theme.colors.overlay};
	font-size: ${(p) => p.theme.font.sizes.large};
	font-family: ${(p) => p.theme.font.family.text};
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
`;

/** Legend dot: the colour swatch beside a semantic key, painted from the key. */
export const Dot = styled.span<{ $c: string; $size: number; $margin: number }>`
	width: ${(p) => p.$size}px;
	height: ${(p) => p.$size}px;
	border-radius: 50%;
	background: ${(p) => p.$c};
	display: inline-block;
	margin-right: ${(p) => p.$margin}px;
`;

/** Icon action: the WebStorm-style glyph button that sits inside an element. */
export const IconButton = styled.button<{ $minWidth: number; $height: number; $padX: number; $fontSize: number; $lineHeight: number }>`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: ${(p) => p.$minWidth}px;
	height: ${(p) => p.$height}px;
	padding: 0 ${(p) => p.$padX}px;
	border: ${(p) => p.theme.border.size} solid ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section};
	border-radius: ${(p) => p.theme.border.radius};
	background: ${(p) => p.theme.colors.overlay};
	color: ${(p) => p.theme.colors.sectionContent};
	font-size: ${(p) => p.$fontSize}px;
	line-height: ${(p) => p.$lineHeight};
	font-family: ${(p) => p.theme.font.family.text};
	cursor: pointer;
	&:hover { background: ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section}; }
	&:disabled { opacity: 0.4; cursor: default; }
`;

/** Text action: a tooltip-only label above an element, faded until hover. */
export const TextButton = styled.button<{ $hover: boolean; $size: number; $fontSize: number; $lineHeight: number }>`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: ${(p) => p.$size}px;
	height: ${(p) => p.$size}px;
	padding: 0;
	border: 0;
	border-radius: ${(p) => p.theme.border.radius};
	background: transparent;
	color: ${(p) => p.theme.colors.status?.dim?.content ?? p.theme.colors.sectionContent};
	font-size: ${(p) => p.$fontSize}px;
	line-height: ${(p) => p.$lineHeight};
	font-family: ${(p) => p.theme.font.family.text};
	cursor: pointer;
	opacity: ${(p) => (p.$hover ? 0 : 1)};
	transition: opacity 90ms ease;
	/* The label is tooltip-only: a wide text chip in the gutter would spill
	   over the code it is supposed to leave alone. */
	& > span { display: none; }
	&:hover { color: ${(p) => p.theme.colors.sectionContent}; background: ${(p) => p.theme.colors.status?.edge?.background ?? p.theme.colors.section}; }
	[data-actions-host]:hover & { opacity: 1; }
	&:disabled { opacity: 0.3; cursor: default; }
`;
