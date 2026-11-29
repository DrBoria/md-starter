import React from "react";

import { Loader } from "@md-code/components/loading";
import type { StatusKeyOf } from "@md-code/styles";
import styled from "styled-components";
import type { DefaultTheme } from "styled-components";

export interface BadgeProps<TTheme extends DefaultTheme = DefaultTheme> {
	/**
	 * Any key of the current theme's `colors.status` map (README §3.4).
	 * The legal keys come from `DefaultTheme`, which the consuming app narrows by
	 * augmenting `styled-components`; the library default is the open `string`.
	 */
	$status?: StatusKeyOf<TTheme>;
	isLoading?: boolean;
}

/**
 * The badge surface plus its content: both colours come from the nearest
 * theme's `colors.status` map for `$status`, falling back to the section pair
 * (README §3.4). The radius is a complete CSS length from the contract.
 */
export const BadgeContainer = styled.div<BadgeProps>`
	padding: ${({ theme }) => theme.offsets.elementContent} calc(2 * ${({ theme }) => theme.offsets.elementContent});
	border-radius: ${({ theme }) => theme.border.radius};
	font-weight: 500;
	text-transform: capitalize;
	height: fit-content;
	display: flex;
	align-items: center;
	font-family: ${({ theme }) => theme.font.family.text};
	gap: ${({ theme }) => theme.offsets.betweenElements};
	background-color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.background ?? theme.colors.section};
	color: ${({ $status, theme }) =>
		($status ? theme.colors.status?.[$status] : undefined)?.content ?? theme.colors.sectionContent};
`;

/** A status badge; `$status` is a key of the current theme's status map. */
export const Badge = <TTheme extends DefaultTheme = DefaultTheme>({
	$status,
	isLoading,
	children,
}: BadgeProps<TTheme> & { children?: React.ReactNode }) => {
	return (
		<BadgeContainer $status={$status}>
			{isLoading && <Loader $size="small" className="mr-2" />}
			{children}
		</BadgeContainer>
	);
};
