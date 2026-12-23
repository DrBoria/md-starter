import 'styled-components';
import type { ThemeInterface } from '@md-code/styles';

declare module 'styled-components' {
    export interface DefaultTheme extends ThemeInterface {
        _brand?: 'keystone';
    }
}
