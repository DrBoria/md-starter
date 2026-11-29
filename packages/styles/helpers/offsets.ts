import type { DefaultTheme } from "styled-components";
import { css } from "styled-components";

import type { TWithBasicElementOffsets } from "@md-code/styles/types";

export const withOffsetsRight = css`
	${({ $offsetRight, theme }: TWithBasicElementOffsets & { theme: DefaultTheme }) =>
		$offsetRight && theme.offsets.betweenElements}
`;

export const withOffsetBottom = css`
	${({ $offsetBottom, theme }: TWithBasicElementOffsets & { theme: DefaultTheme }) =>
		$offsetBottom && theme.offsets.betweenElements}
`;
