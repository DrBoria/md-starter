import { css } from "styled-components";

import type { TWithSpaceBetween } from "@md/styles/types";

export const withSpaceBetween = css<TWithSpaceBetween>`
	${({ $spaceBetween }) => ($spaceBetween ? "display: flex;" : "")}
	${({ $spaceBetween }) => ($spaceBetween ? "justify-content: space-between;" : "")}
`;
