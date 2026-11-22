import 'styled-components';
import type { ThemeInterface } from '@md/styles';
import type { SurfaceTheme } from './default/data-display/CodeDiff/styles/theme-types';

/*
 * DefaultTheme is the @md contract, plus the OPTIONAL surface shell of the
 * code-diff feature theme. `SurfaceTheme` is optional because it is not a
 * contract vocabulary: the code-diff board's internal styled components read
 * `p.theme.mono` etc. from the feature theme that the section derives and
 * installs with its own nested ThemeProvider. See CodeDiff/README.md.
 */
declare module 'styled-components' {
    export interface DefaultTheme extends ThemeInterface, Partial<SurfaceTheme> {
        _brand?: 'sections';
    }
}
