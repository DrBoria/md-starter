import 'styled-components';
import type { ThemeInterface } from '@md/styles';

/*
 * DefaultTheme IS the @md contract. The code-diff board no longer carries a
 * feature theme of its own: its styled components read the same contract fields
 * as every other section (`theme.colors…`, `theme.font…`, `theme.zIndex…`), so
 * `useTheme()` inside the board resolves to the nearest zone theme (a consumer's
 * pair theme or the section's `codeBoard`).
 */
declare module 'styled-components' {
    export interface DefaultTheme extends ThemeInterface {
        _brand?: 'sections';
    }
}
