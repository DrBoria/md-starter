import React from 'react';
import * as colorThemes from '@md-code/styles/themes/colors';
import { ModalProvider } from "@md-code/components/modals";
import { LoggerProvider } from "@md-code/components/toasts";
import { PageTitle } from "@md-code/components/typography";
import { ThemeProvider } from '@md-code/styles';
import type { ThemeInterface } from '@md-code/styles/types';
import {
    demoStatusThemes,
    withDemoStatusTheme,
} from './components/theme-editor/demoStatusTheme';

const Wrapper = ({ children }: { children: React.ReactNode }) => {
    const childrenArray = React.useMemo(() => React.Children.toArray(children), [children]);

    // Safer check for ThemeEditor example
    const isThemeEditorExample = childrenArray.some(
        (child) => {
            if (!React.isValidElement(child)) return false;
            const typeName = (child.type as { name?: string; displayName?: string })?.name || (child.type as { name?: string; displayName?: string })?.displayName || '';
            const code = (child.props as { code?: string })?.code || '';
            return typeName.includes('ThemeEditor') || code.includes('ThemeEditor');
        }
    );

    // For only test Id we do not generate multiple themes
    if (isThemeEditorExample) {
        return <>{children}</>;
    }

    const validThemes = Object.entries(colorThemes).filter(
        ([key, theme]) => typeof theme === 'object' && key !== 'default' && (theme as { colors: { section: string } }).colors?.section
    ) as [string, ThemeInterface][];

    return (
        <ThemeProvider key="root-theme-provider" theme={demoStatusThemes.viking}>
            <ModalProvider>
                <LoggerProvider>
                    {validThemes.map(([themeName, theme]) => {
                        // Each zone provider gets ITS OWN status map (README §2, §3.4).
                        // Unknown themes still get a typed (empty) map.
                        const zoneTheme = demoStatusThemes[themeName] ?? withDemoStatusTheme(theme);
                        return (
                            <ThemeProvider key={themeName} theme={zoneTheme}>
                                <div style={{ background: `${theme.colors.section}`, marginBottom: '16px' }}>
                                    <PageTitle>{themeName}</PageTitle>
                                    {children}
                                </div>
                            </ThemeProvider>
                        );
                    })}
                </LoggerProvider>
            </ModalProvider>
        </ThemeProvider>
    );
};

export default Wrapper;
