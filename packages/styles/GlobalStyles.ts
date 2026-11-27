import { createGlobalStyle } from "styled-components";
import reset from "styled-reset";

/**
 * The page's own reset, mounted once beside `ThemeProvider`: styled-reset, the
 * HTML5 display rules older browsers need, and the `body` ink/surface pair and
 * base line-height the THEME declares. A global stylesheet may only READ the
 * theme — the base line-height comes from `variables.font`, which the provider
 * turns into CSS, so no number is typed here (README §1.3, §5.6).
 */
export const GlobalStyles = createGlobalStyle`
  ${reset}

  /* HTML5 display-role reset for older browsers */
  article, aside, details, figcaption, figure, 
  footer, header, hgroup, menu, nav, section {
    display: block;
  }

  body {
    line-height: ${({ theme }) => theme.variables.font.lineHeight};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol";
    background-color: ${({ theme }) => theme.colors.section};
    color: ${({ theme }) => theme.colors.sectionContent};
  }

  ol, ul {
    list-style: none;
  }

  blockquote, q {
    quotes: none;
  }

  blockquote::before, blockquote::after,
  q::before, q::after {
    content: '';
    content: none;
  }

  table {
    border-collapse: collapse;
    border-spacing: 0;
  }

  * {
    box-sizing: border-box;
  }

  a {
    text-decoration: none;
    color: inherit;
  }
`;
