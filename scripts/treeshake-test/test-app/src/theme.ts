import { baseTheme } from "@md-code/styles";
import type { ThemeInterface } from "@md-code/styles";

/**
 * A theme a customer would write: the shipped base theme with the values that
 * differ replaced in place. A theme is a COMPLETE `ThemeInterface` — the
 * provider hands it down as is and does not merge it with `baseTheme`, so every
 * key the app reads must be present here.
 */
export const customTheme: ThemeInterface = {
  ...baseTheme,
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
