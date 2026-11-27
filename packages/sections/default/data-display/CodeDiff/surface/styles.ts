import styled from "styled-components";

/** The backdrop SVG: an absolutely-positioned layer under the columns. Its
 *  geometry and z-order are structural (the ribbon layer sits below the text),
 *  so only pointer enablement is expressed here. */
export const Layer = styled.svg<{ $zSurface: number }>`
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	z-index: ${({ $zSurface }) => $zSurface};
	overflow: hidden;
	pointer-events: none;

	& [data-ribbon] {
		cursor: pointer;
	}

	& [data-ribbon] path {
		pointer-events: auto;
	}

	& text {
		pointer-events: auto;
		cursor: default;
	}
`;
