import type { ThemeInterface } from './types.js';
import baseTheme from './baseTheme.js';

/**
 * A ZONE theme for the code-editing situation (README §2): a complete design
 * context for a code surface, not a colour preference. A component nests a
 * `ThemeProvider` around its code zone and the whole subtree resolves its
 * contract fields against this theme.
 *
 * The code surface IS text, so both font roles resolve to monospace — the
 * contract has no `code` family anymore, a code zone is exactly what a zone
 * theme is for (README §5.5, §6). It is neutral: everything except the
 * typography is inherited from the abstract `baseTheme`, so no new contract
 * fields are invented here.
 */
const codeEditor = {
  ...baseTheme,
  theme: 'codeEditor',
  font: {
    ...baseTheme.font,
    family: {
      // The code surface is text: both roles read as monospace.
      text: 'monospace',
      title: 'monospace',
    },
    weight: {
      ...baseTheme.font.weight,
      // Code stays regular weight regardless of the outer theme's headings.
      text: '400',
    },
    transform: {
      ...baseTheme.font.transform,
      // Code is never re-cased: the source must read exactly as written.
      text: 'none',
    },
  },
} satisfies ThemeInterface;

export default codeEditor;
