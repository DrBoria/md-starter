import React from 'react';
import { Dimensions } from 'react-native';
import { ThemeProvider } from 'styled-components/native';
import { baseTheme } from '@md/styles/themes';
import { mergeDeep } from '@md-code/utils/mapping/mergeDeep';
import type { ThemeInterface } from '@md/styles/themes/types';

// Get device screen width
const { width: screenWidth } = Dimensions.get('window');

// Define nativeBaseTheme with new values
const nativeBaseTheme = {
  elements: {
    header: {
      height: `${baseTheme.variables.header.height.mobile}px`,
    },
  },
  // The contract declares these fields as COMPLETE CSS lengths (README §5.4),
  // so the native adapter adds the unit once, here — components then read the
  // value verbatim and never append `px` themselves.
  border: {
    radius: `${baseTheme.variables.border.radius}px`,
    size: `${baseTheme.variables.border.size}px`,
  },
  offsets: {
    // Calculate page offset based on screen width and theme values
    page: `${(screenWidth - baseTheme.screens.desktop.width - baseTheme.variables.offsets.section.mobile) / 2}px`,
    section: `${baseTheme.variables.offsets.section.mobile}px`,
    betweenElements: `${baseTheme.variables.offsets.betweenElements.mobile}px`,
    elementContent: `${baseTheme.variables.offsets.elementContent.mobile}px`,
  },
};

const ThemeProviderNative = ({ children, theme = {} }: { children: React.ReactNode, theme?: Partial<ThemeInterface> }) => {
  // Deep merge baseTheme with native overrides and custom theme
  const mergedTheme = mergeDeep<ThemeInterface>(
    baseTheme,
    nativeBaseTheme,
    theme
  );

  return (
    <ThemeProvider theme={mergedTheme}>
      <>{children}</>
    </ThemeProvider>
  );
};

export default ThemeProviderNative;


