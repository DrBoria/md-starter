import { css } from "styled-components";

import type { TFullWidth } from "@md-code/styles/types";

export const withFullWidth = css<TFullWidth>`
	${({ $fullWidth }) => ($fullWidth ? "width: 100%" : "")}
`;
