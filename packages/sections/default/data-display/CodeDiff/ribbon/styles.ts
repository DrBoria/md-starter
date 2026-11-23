import styled from "styled-components";

/** The connector holder: an absolutely-positioned, hover-active anchor for the
 *  WebStorm-style merge actions that sit between two columns. */
export const Holder = styled.div<{ $x: number; $y: number; $zBadge: number; $center: string }>`
	position: absolute;
	left: ${({ $x }) => $x}px;
	top: ${({ $y }) => $y}px;
	transform: ${({ $center }) => $center};
	z-index: ${({ $zBadge }) => $zBadge};
	display: inline-flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	pointer-events: auto;
`;
