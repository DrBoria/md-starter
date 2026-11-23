import styled from "styled-components";

/** The connector holder: an absolutely-positioned, hover-active anchor for the
 *  WebStorm-style merge actions that sit between two columns. */
export const Holder = styled.div<{ $x: number; $y: number }>`
	position: absolute;
	left: ${(p) => p.$x}px;
	top: ${(p) => p.$y}px;
	transform: translate(-50%, -50%);
	z-index: ${(p) => p.theme.zIndex.boardBadge};
	display: inline-flex;
	align-items: center;
	gap: ${(p) => p.theme.offsets.betweenElements};
	pointer-events: auto;
`;
