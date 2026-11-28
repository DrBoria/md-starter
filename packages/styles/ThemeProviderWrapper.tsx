import { ThemeProvider } from "styled-components";

import { MediaProvider, ResetStyle } from "./theme-provider/styles.js";
import type { ThemeProviderWrapperProps } from "./types.js";

const ThemeProviderWrapper = ({ children, theme }: ThemeProviderWrapperProps) => (
	<ThemeProvider theme={theme}>
		<>
			<link href="https://fonts.cdnfonts.com/css/norse" rel="stylesheet" />
			<ResetStyle />
			<MediaProvider>{children}</MediaProvider>
		</>
	</ThemeProvider>
);

export default ThemeProviderWrapper;
