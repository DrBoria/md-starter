import React, { useState } from "react";
import { ThemeProvider } from "styled-components";

import { MediaProvider, ResetStyle } from "./theme-provider/styles.js";
import baseTheme from "./themes/baseTheme.js";
import type { ThemeProviderWrapperProps } from "./types.js";

const ThemeProviderWrapper = ({ children, theme: colorTheme }: ThemeProviderWrapperProps) => {
	const [base] = useState(baseTheme);

	// Merge base theme with color theme
	const mergedTheme = React.useMemo(() => {
		// If colorTheme has nested 'colors', use it.
		const mergedColors = {
			...base.colors,
			...(colorTheme?.colors || {}),
		};

		// Deep merge font to preserve base sizes if specific theme doesn't provide them
		const font = {
			...base.font,
			...(colorTheme?.font || {}),
		};

		return {
			...base,
			...colorTheme,
			colors: mergedColors,
			font,
		};
	}, [base, colorTheme]);

	return (
		<ThemeProvider theme={mergedTheme}>
			<>
				<link href="https://fonts.cdnfonts.com/css/norse" rel="stylesheet" />
				<ResetStyle />
				<MediaProvider>{children}</MediaProvider>
			</>
		</ThemeProvider>
	);
};

export default ThemeProviderWrapper;
