import { Button } from "@md-code/components/button";
import { Chip } from "@md-code/components/chip";
import { Stack } from "@md-code/components/stack";

/**
 * E-components-three: exactly three components, imported by subpath (never the
 * barrel). `icons` and `loading` are expected transitively — `Button` renders a
 * `LucideIcon` and a `Loader`. Nothing else from the package may be bundled.
 */
export const App = () => (
  <Stack>
    <Button text="Save" />
    <Chip>3</Chip>
  </Stack>
);
