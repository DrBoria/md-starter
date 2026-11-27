// The canvas's styled pieces, reading ONLY the `@md` contract (README §6):
// entity pairs, `border.*`, `font.*`, `offsets.*`, `elements.*` and the ready
// `effects.interaction.*` fragments. Every colour that is NOT a base contract
// field (the zone chrome and the kind tones) is resolved in JavaScript and
// handed in as a transient prop — so no template reads an absent status/zIndex
// key. Geometry values that are not tokens (the SVG height) arrive as props too.

import styled from "styled-components";

// The viewport: the surface the SVG sits on, framed in the zone's hairline ink.
// It is deliberately NOT positioned: the parent wrapper anchors the floating
// zoom bar, so the bar paints ABOVE the (static) canvas instead of being under
// the SVG. A places overlay anchors to that same wrapper (or the fullscreen
// overlay in preview mode).
export const Canvas = styled.div<{ $panning?: boolean; $bg: string; $edge: string }>`
	max-width: 100%;
	min-width: 0;
	overflow: hidden;
	touch-action: none;
	background: ${({ $bg }) => $bg};
	border: ${({ theme, $edge }) => `${theme.border.size} solid ${$edge}`};
	border-radius: ${({ theme }) => theme.border.radius};
	cursor: ${({ $panning }) => ($panning ? "grabbing" : "grab")};
`;

// The drawing itself. Its height is a JS-computed prop (so the template carries
// no raw px literal); the viewBox scales the graph to it.
export const GraphSvg = styled.svg<{ $full?: boolean; $height: string }>`
	display: block;
	width: 100%;
	max-width: 100%;
	touch-action: none;
	${({ $full, $height }) => `height: ${$full ? "100%" : $height};`}
`;

// The floating zoom bar, top-right of the canvas.
export const ZoomBar = styled.div<{ $bg: string; $edge: string }>`
	position: absolute;
	right: ${({ theme }) => theme.offsets.elementContent};
	top: ${({ theme }) => theme.offsets.elementContent};
	display: flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	padding: ${({ theme }) => theme.offsets.betweenElements};
	border-radius: ${({ theme }) => theme.border.radius};
	border: ${({ theme, $edge }) => `${theme.border.size} solid ${$edge}`};
	background: ${({ $bg }) => $bg};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.small};
	user-select: none;
`;

// One zoom control. States come from the theme's interaction fragments (§4.3).
export const ZoomBtn = styled.button`
	min-width: ${({ theme }) => theme.elements.icons.width};
	height: ${({ theme }) => theme.elements.icons.height};
	border: 0;
	border-radius: ${({ theme }) => theme.elements.icons.radius};
	background: transparent;
	color: ${({ theme }) => theme.colors.sectionContent};
	font: inherit;
	cursor: pointer;

	&:hover {
		${({ theme }) => theme.effects.interaction.hover}
	}

	&:disabled {
		${({ theme }) => theme.effects.interaction.disabled}
	}
`;

// The percentage is a button too (click = fit again), so it sizes to its text.
export const Pct = styled(ZoomBtn)`
	min-width: ${({ theme }) => theme.elements.icons.width};
	padding: 0 ${({ theme }) => theme.offsets.betweenElements};
`;

// Fullscreen preview: the SAME graph drawn over the whole window.
export const Overlay = styled.div<{ $bg: string; $z: number }>`
	position: fixed;
	inset: 0;
	z-index: ${({ $z }) => $z};
	display: flex;
	flex-direction: column;
	background: ${({ $bg }) => $bg};
	padding: ${({ theme }) => theme.offsets.section};
	gap: ${({ theme }) => theme.offsets.betweenElements};
`;

// The fullscreen header bar: a plain flex row whose type comes from the theme
// (family + size). It sets no colour of its own — it inherits the overlay zone's
// content ink from the fullscreen `Overlay` surface it stands on.
export const OverlayHead = styled.div`
	display: flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ theme }) => theme.colors.sectionContent};
`;

// The host a consumer's `renderPlaces` fills: an overlay ON the canvas.
export const PlacesHost = styled.div<{ $bg: string; $edge: string }>`
	position: absolute;
	left: ${({ theme }) => theme.offsets.elementContent};
	bottom: ${({ theme }) => theme.offsets.elementContent};
	right: ${({ theme }) => theme.offsets.elementContent};
	overflow: auto;
	padding: ${({ theme }) => theme.offsets.elementContent};
	border-radius: ${({ theme }) => theme.border.radius};
	border: ${({ theme, $edge }) => `${theme.border.size} solid ${$edge}`};
	background: ${({ $bg }) => $bg};
	color: ${({ theme }) => theme.colors.sectionContent};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.small};
`;

// The hover line under the drawing.
export const Line = styled.div`
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ theme }) => theme.colors.sectionContent};
`;
