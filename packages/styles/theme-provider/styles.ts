import styled, { createGlobalStyle } from "styled-components";
import StyledReset from "styled-reset";

import type { Theme } from "@md-code/styles/types";

/**
 * The provider's CSS variables — the ONE place media queries live (README §1.3):
 * every variable is a numeric theme field turned into a length here, and the same
 * variable is re-declared per device breakpoint so a component never writes a
 * media query of its own. `--page-offset` is derived from the desktop width and
 * the section rhythm rather than typed, and the modal takes the screen when it
 * cannot fit the page.
 */
export const MediaProvider = styled.div`
	${({ theme }: { theme: Theme }) => {
		return `
    --border-radius: ${theme.variables.border.radius}px;
    --border-size: ${theme.variables.border.size}px;
    --glass-effect: ${theme.effects.texture};

    --page-offset: calc((100% - ${theme.screens.desktop.width}px - ${theme.offsets.section}) / 2);

    --sidebar-width: ${theme.variables.sidebar.width}px;
    --height-header: ${theme.variables.header.height.mobile}px;
    --offset-section: ${theme.variables.offsets.section.mobile}px;
    --offset-between-elements: ${theme.variables.offsets.betweenElements.mobile}px;
    --offset-element-content: ${theme.variables.offsets.elementContent.mobile}px;
    --min-width-form: 100%;
    
    --modal-width: 100%;
    --modal-height: calc(100vh - ${theme.variables.offsets.section.mobile * 2}px);

    @media (min-width: ${theme.screens.tablet.width}px) {
      --height-header: ${theme.variables.header.height.tablet}px;
      --offset-section: ${theme.variables.offsets.section.tablet}px;
      --offset-between-elements: ${theme.variables.offsets.betweenElements.tablet}px;
      --offset-element-content: ${theme.variables.offsets.elementContent.tablet}px;
      --min-width-form: 120px;
    }

    @media (min-width: ${theme.screens.desktop.width}px) {
      --height-header: ${theme.variables.header.height.desktop}px;
      --offset-section: ${theme.variables.offsets.section.desktop}px;
      --offset-between-elements: ${theme.variables.offsets.betweenElements.desktop}px;
      --offset-element-content: ${theme.variables.offsets.elementContent.desktop}px;
      --min-width-form: 120px;
      
      --modal-width: 90vw;
      --modal-height: 90vh;
    }
  `;
	}}
`;

/**
 * The root text defaults every zone inherits: zeroed margins, the theme's text
 * family, size and spacing, and the document's base weight/line-height from
 * `variables.font` — the reset reads the theme exactly like a component does, so
 * a new design changes it by DATA, not by editing this file (README §1.3, §5.6).
 */
export const ResetStyle = createGlobalStyle`
${StyledReset}
  
html,
body {
  margin: 0;
  padding: 0;
  font-weight: ${({ theme }: { theme: Theme }) => theme.variables.font.weight};
  font-size: ${({ theme }: { theme: Theme }) => theme.font.sizes.regular};
  font-family: ${({ theme }: { theme: Theme }) => theme.font.family.text};
  background-color: ${({ theme }: { theme: Theme }) => theme.colors.section};
}

* {
  box-sizing: border-box;
  letter-spacing: ${({ theme }: { theme: Theme }) => theme.font.spacing};
}
`;
