import styled, { css } from "styled-components";

/**
 * The editor frame: a section surface with a visible border in the section
 * content colour (wave decision В1), the theme's surface texture and its
 * section shadow. The height is the form height unless the caller asks for
 * full height.
 */
export const CodeEditorContainer = styled.div<{ $fullHeight?: boolean }>`
	border-radius: ${({ theme }) => theme.border.radius};
	margin-bottom: ${({ theme }) => theme.offsets.elementContent};
	overflow: auto;
	${({ $fullHeight, theme }) =>
		$fullHeight
			? css`
					height: 100%;
				`
			: css`
					height: ${theme.elements.form.height};
				`}
	border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
	background-color: ${({ theme }) => theme.colors.section};

	/*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The frame cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the frame without a name check.
   */
	background-image: ${({ theme }) => theme.effects.texture};
	backdrop-filter: ${({ theme }) => theme.effects.texture};
	box-shadow: ${({ theme }) => theme.shadows.section};

	/* The editor frame lives inside the code-editor zone theme, whose text
     role IS monospace (there is no code family, README §5.5). */
	font-family: ${({ theme }) => theme.font.family.text};

	pre {
		background-color: transparent;
	}

	/* The code is content on the section surface: section content colour plus
     the theme's content (ink/glow) text-shadow. */
	pre,
	textarea {
		color: ${({ theme }) => theme.colors.sectionContent};
		text-shadow: ${({ theme }) => theme.shadows.content};
	}

	div {
		line-height: 1.5;
	}
`;
