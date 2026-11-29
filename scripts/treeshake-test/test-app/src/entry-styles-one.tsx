import { baseTheme, ThemeProvider } from "@md-code/styles";

/**
 * E-styles-one-theme: a consumer that imports ONE theme (`baseTheme`) and wraps
 * its app in `ThemeProvider` once. No other shipped theme may reach this bundle.
 */
export const App = () => (
  <ThemeProvider theme={baseTheme}>
    <div>base</div>
  </ThemeProvider>
);
