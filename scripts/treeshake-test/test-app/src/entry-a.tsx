import { Button } from "@md-code/components/button";
import { Input } from "@md-code/components/input";
import { ThemeProvider } from "@md-code/styles";

import { customTheme } from "./theme";

/**
 * Entry A: two components from one package + a custom theme.
 * Nothing is rendered here (the module stays side-effect free); the browser
 * build mounts `<App />`, the assertion build only measures what is reachable
 * from this module.
 */
export const App = () => (
  <ThemeProvider theme={customTheme}>
    <Button data-testid="btn" text="Save" />
    <Input data-testid="inp" defaultValue="hello" />
  </ThemeProvider>
);
