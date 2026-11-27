import styled from "styled-components";
import { ATOM } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

// The atoms' and actions' paint, kept beside their components. Every colour and
// every size reads the nearest `@md` contract theme (README §5). The handful of
// control dimensions the contract has no semantic home for (chip pill padding,
// dot size, icon box) arrive as transient props fed from JS constants in the
// component files (the `$rowHeight`/`$indent` pattern, README §4.4).

/** Typography glyph: mono text sized from the board theme. The ink arrives as
 *  a transient prop (a published atom: the caller resolves `dim` vs the default
 *  `sectionContent`), so the template never branches on a status path. */
export const Typography = styled.span<{ $ink?: string; $size?: number }>`
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ $size }) => $size ?? ATOM.TypographySize}px;
	color: ${({ $ink, theme }) => $ink ?? theme.colors.sectionContent};
`;

/** Chip surface: a rounded pill whose border/fill invert when it is `on`. */
export const ChipButton = styled.button<{
	$on?: boolean;
	$padY: number;
	$padX: number;
	$radius: number;
	$lineHeight: number;
	$edge: string;
	$ink: string;
}>`
	padding: ${({ $padY }) => $padY}px ${({ $padX }) => $padX}px;
	border-radius: ${({ $radius }) => $radius}px;
	border: ${({ theme }) => theme.border.size} solid
		${({ $on, $edge, theme }) => ($on === true ? theme.colors.sectionContent : $edge)};
	background: ${({ $on, theme }) => ($on === true ? theme.colors.overlay : "transparent")};
	color: ${({ $ink }) => $ink};
	font-size: ${({ theme }) => theme.font.sizes.small};
	line-height: ${({ $lineHeight }) => $lineHeight}px;
	font-family: ${({ theme }) => theme.font.family.text};
	cursor: pointer;

	&:hover {
		border-color: ${({ theme }) => theme.colors.sectionContent};
	}
`;

/** Toolbar strip: the wrapping panel that hosts a row's actions. */
export const Bar = styled.div<{ $gap: number; $padY: number; $padX: number; $edge: string }>`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: ${({ $gap }) => $gap}px;
	padding: ${({ $padY }) => $padY}px ${({ $padX }) => $padX}px;
	border-bottom: ${({ theme }) => theme.border.size} solid ${({ $edge }) => $edge};
	background: ${({ theme }) => theme.colors.overlay};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.large};
`;

/** Legend row: a panel strip listing the theme's semantic keys. */
export const LegendRow = styled.div<{ $gap: number; $padY: number; $padX: number; $edge: string; $ink: string }>`
	display: flex;
	flex-wrap: wrap;
	gap: ${({ $gap }) => $gap}px;
	align-items: center;
	padding: ${({ $padY }) => $padY}px ${({ $padX }) => $padX}px;
	border-bottom: ${({ theme }) => theme.border.size} solid ${({ $edge }) => $edge};
	background: ${({ theme }) => theme.colors.overlay};
	font-size: ${({ theme }) => theme.font.sizes.large};
	font-family: ${({ theme }) => theme.font.family.text};
	color: ${({ $ink }) => $ink};
`;

/** Legend dot: the colour swatch beside a semantic key, painted from the key. */
export const Dot = styled.span<{ $c: string; $size: number; $margin: number }>`
	width: ${({ $size }) => $size}px;
	height: ${({ $size }) => $size}px;
	border-radius: 50%;
	background: ${({ $c }) => $c};
	display: inline-block;
	margin-right: ${({ $margin }) => $margin}px;
`;

/** Icon action: the WebStorm-style glyph button that sits inside an element. */
export const IconButton = styled.button<{
	$minWidth: number;
	$height: number;
	$padX: number;
	$fontSize: number;
	$lineHeight: number;
	$edge: string;
}>`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: ${({ $minWidth }) => $minWidth}px;
	height: ${({ $height }) => $height}px;
	padding: 0 ${({ $padX }) => $padX}px;
	border: ${({ theme }) => theme.border.size} solid ${({ $edge }) => $edge};
	border-radius: ${({ theme }) => theme.border.radius};
	background: ${({ theme }) => theme.colors.overlay};
	color: ${({ theme }) => theme.colors.sectionContent};
	font-size: ${({ $fontSize }) => $fontSize}px;
	line-height: ${({ $lineHeight }) => $lineHeight};
	font-family: ${({ theme }) => theme.font.family.text};
	cursor: pointer;

	&:hover {
		background: ${({ $edge }) => $edge};
	}

	&:disabled {
		${({ theme }) => theme.effects.interaction.disabled}
	}
`;

/** Text action: a tooltip-only label above an element, faded until hover. */
export const TextButton = styled.button<{
	$opacity: number;
	$revealed: number;
	$size: number;
	$fontSize: number;
	$lineHeight: number;
	$edge: string;
	$ink: string;
}>`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: ${({ $size }) => $size}px;
	height: ${({ $size }) => $size}px;
	padding: 0;
	border: 0;
	border-radius: ${({ theme }) => theme.border.radius};
	background: transparent;
	color: ${({ $ink }) => $ink};
	font-size: ${({ $fontSize }) => $fontSize}px;
	line-height: ${({ $lineHeight }) => $lineHeight};
	font-family: ${({ theme }) => theme.font.family.text};
	cursor: pointer;
	opacity: ${({ $opacity }) => $opacity};
	transition: opacity ${ATOM.TextButtonFadeMs}ms ease;

	/* The label is tooltip-only: a wide text chip in the gutter would spill
	   over the code it is supposed to leave alone. */
	& > span {
		display: none;
	}

	&:hover {
		color: ${({ theme }) => theme.colors.sectionContent};
		background: ${({ $edge }) => $edge};
	}

	[data-actions-host]:hover & {
		opacity: ${({ $revealed }) => $revealed};
	}

	&:disabled {
		${({ theme }) => theme.effects.interaction.disabled}
	}
`;
