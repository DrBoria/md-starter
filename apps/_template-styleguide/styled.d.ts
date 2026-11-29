import 'styled-components';
import type { ThemeInterface } from '@md-code/styles';
import type { StyleguideStatus } from './components/theme-editor/demoStatusTheme';

/**
 * App-wide narrowing: every component in this app resolves its `$status`/`tone`
 * keys from the application's own status vocabulary (the union of the status
 * keys its themes declare). Per-zone narrowing on top of that is done by the
 * generic `Zone` helper in `components/theme-editor/Zone.tsx`.
 */
declare module 'styled-components' {
    export interface DefaultTheme extends ThemeInterface<StyleguideStatus> {
        _brand?: 'styleguide';
    }
}
