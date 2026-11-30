import { HamburgerMenu } from "@md-code/sections/hamburger-menu";

/**
 * E-sections-one: one section, imported by subpath. It renders no other section
 * and imports no component at runtime, so the bundle must hold exactly this
 * section's own module.
 */
export const App = () => <HamburgerMenu />;
