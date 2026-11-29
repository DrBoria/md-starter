import { FiX, FiSearch } from "react-icons/fi";
import styled, { css } from "styled-components";

import { Button } from "@md-code/components/button";

import type { TWithBasicElementOffsets } from "@md-code/styles";
import { withOffsetBottom, withOffsetsRight } from "@md-code/styles";

/** The search trigger button inherits the Button look without its own border. */
export const ButtonWrapper = styled(Button)`
	border: none;
`;

/** The magnifier icon, hidden while the field is open (the cross is shown). */
export const SearchIcon = styled(FiSearch)`
	visibility: visible;
	opacity: 1;
	transition:
		visibility 0s,
		opacity ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.linear};
`;

/** The close icon, shown only while the field is open. */
export const CrossIcon = styled(FiX)`
	display: none;
`;

/**
 * The search container: a section surface that expands to full width when
 * open. It borrows the theme's texture, silhouette and section shadow; the
 * open/closed width is the only thing the component decides itself.
 */
export const Container = styled.div<TWithBasicElementOffsets & { $isOpen: boolean }>`
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	${({ $isOpen, theme }) =>
		$isOpen
			? css`
					width: 100%;
				`
			: css`
					width: ${theme.elements.form.height};
				`}
	height: ${({ theme }) => theme.elements.form.height};
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
	padding: ${({ theme }) => theme.offsets.elementContent};
	background-color: ${({ theme }) => theme.colors.section};

	/*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The bar cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the bar without a name check.
   */
	background-image: ${({ theme }) => theme.effects.texture};
	backdrop-filter: ${({ theme }) => theme.effects.texture};
	border-radius: ${({ theme }) => theme.border.radius};
	clip-path: ${({ theme }) => theme.geometry.shape};
	box-shadow: ${({ theme }) => theme.shadows.section};
	transition: all ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};

	${CrossIcon} {
		display: ${({ $isOpen }) => $isOpen && "block"};
	}
	${SearchIcon} {
		display: ${({ $isOpen }) => $isOpen && "none"};
	}
`;
