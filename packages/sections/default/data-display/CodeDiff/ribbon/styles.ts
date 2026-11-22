import styled from "styled-components";

/** The connector holder: an absolutely-positioned, hover-active anchor for the
 *  WebStorm-style merge actions that sit between two columns. */
export const Holder = styled.div<{ $x: number; $y: number }>`
	position: absolute;
	left: ${(p) => p.$x}px;
	top: ${(p) => p.$y}px;
	transform: translate(-50%, -50%);
	z-index: 3;
	display: inline-flex;
	align-items: center;
	gap: 2px;
	pointer-events: auto;
`;
