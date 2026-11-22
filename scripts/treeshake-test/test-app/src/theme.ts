import { baseTheme } from "@md/styles";
import type { ThemeInterface } from "@md/styles";

/**
 * A theme a customer would write: only the values that differ from the shipped
 * base theme. `ThemeProvider` shallow-merges top-level keys (and deep-merges
 * `colors`/`font`), so nested objects must be spread from `baseTheme`.
 */
export const customTheme: Partial<ThemeInterface> = {
  colors: {
    ...baseTheme.colors,
    section: "#0b0e0f",
    highlighted: "#123456",
  },
  variables: {
    ...baseTheme.variables,
    border: {
      ...baseTheme.variables.border,
      radius: 42,
    },
  },
};
