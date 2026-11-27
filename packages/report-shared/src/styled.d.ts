import type { ThemeInterface } from "@md/styles/themes/types";

// `p.theme` inside a styled template is `DefaultTheme`, and the report apps
// install `reportTheme` — a `@md/styles` contract ZONE — as exactly that. This
// is the same module augmentation `@md/styles/styled.d.ts` declares for an app;
// it is restated HERE because this package is typechecked on its own (the report
// screens it owns live outside any app's `tsconfig`), and the augmentation is
// the contract those screens read.
declare module "styled-components" {
	export interface DefaultTheme extends ThemeInterface {}
}
