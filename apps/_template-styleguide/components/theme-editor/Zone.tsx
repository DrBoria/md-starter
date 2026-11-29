import React from 'react';
import { ThemeProvider } from '@md-code/styles';
import { Badge } from '@md-code/components/badge';
import type { BadgeProps } from '@md-code/components/badge';
import { Button } from '@md-code/components/button';
import type { ButtonProps } from '@md-code/components/button';
import type { DefaultTheme } from 'styled-components';

/**
 * Typed zone bindings: the same components, but their `$status`/`tone` keys are
 * bound to THIS zone's theme type. Inside a viking zone only viking status keys
 * typecheck; inside a liquidGlass zone only liquidGlass keys do.
 */
export interface ZoneBind<TTheme extends DefaultTheme> {
  Badge: (props: BadgeProps<TTheme> & { children?: React.ReactNode }) => React.ReactElement;
  Button: (props: ButtonProps<TTheme>) => React.ReactElement;
}

export interface ZoneProps<TTheme extends DefaultTheme> {
  theme: TTheme;
  render: (bind: ZoneBind<TTheme>) => React.ReactNode;
}

/**
 * Per-zone typed theme wrapper.
 *
 * styled-components' own `ThemeProvider` cannot narrow child JSX by theme type
 * (children are typechecked where they are written, not by the provider), so
 * the zone exposes a typed render callback instead. Passing components through
 * `Badge<TTheme>`/`Button<TTheme>` is what makes a foreign status key an error.
 */
export const Zone = <TTheme extends DefaultTheme,>({ theme, render }: ZoneProps<TTheme>) => (
  <ThemeProvider theme={theme}>
    {render({
      Badge: (props) => <Badge<TTheme> {...props} />,
      Button: (props) => <Button<TTheme> {...props} />,
    })}
  </ThemeProvider>
);
