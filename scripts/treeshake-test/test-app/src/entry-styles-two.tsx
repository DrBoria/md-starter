import { ThemeProvider, viking } from "@md-code/styles";

/**
 * E-styles-second-theme: the control for the styles gate. Same package, the
 * second top-level theme (`viking`) instead of `baseTheme` — `baseTheme`'s data
 * must not leak into the bundle, even though `viking` is derived from it at
 * build time inside the package.
 */
export const App = () => (
  <ThemeProvider theme={viking}>
    <div>viking</div>
  </ThemeProvider>
);
