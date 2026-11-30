import { Button } from "@md-code/components/button";
import { ThemeProvider } from "@md-code/styles";

import { customTheme } from "./theme";

/**
 * Entry B: the control. Same package, only `Button` imported.
 * Every other component — including `Input` from entry A — must be absent from
 * the bundle built from this module.
 */
export const App = () => (
  <ThemeProvider theme={customTheme}>
    <Button data-testid="btn" text="Save" />
  </ThemeProvider>
);
