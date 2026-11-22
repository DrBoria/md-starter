import { useMemo } from 'react';
import type { ReactElement } from 'react';
import { ThemeProvider, useTheme } from 'styled-components';

import type { ThemeInterface } from '@md/styles/types';

import { Board } from './board/index.js';
import type { BoardProps } from './board/types.js';
import {
  boardThemeFromContract,
  codeZoneFromContract,
} from './styles/from-contract.js';

/** Derives the board's feature theme from the `@md` contract and merges a
 *  caller-supplied override LAST, so an owner can retune one semantic key. */
const BoardOnContract = (props: BoardProps): ReactElement => {
  const theme: ThemeInterface = useTheme();
  const derived = useMemo(() => boardThemeFromContract(theme), [theme]);

  const merged = useMemo(
    () => ({
      ...derived,
      ...props.theme,
      colors: { ...derived.colors, ...props.theme?.colors },
    }),
    [derived, props.theme],
  );

  return <Board {...props} theme={merged} />;
};

/**
 * `CodeDiff` — the code-diff SECTION, wired to the `@md` styles contract.
 *
 * Boundary contract:
 * - The section reads ONLY `@md` theme fields (`useTheme()` typed by
 *   `ThemeInterface`). It never reads an `@md` field anywhere else.
 * - It nests a code ZONE (README §2/§5.5) so the board's `mono` role is the
 *   zone's monospace family, while the palette stays the nearest theme's.
 * - It derives the board's internal feature theme from the contract
 *   (`styles/from-contract.ts`) and hands it to `Board` as its `theme` prop.
 *   Inside, `BoardProvider` installs that feature theme on its own
 *   `ThemeProvider`, and the board's styled components keep reading their own
 *   `p.theme.*` feature fields. That internal library is deliberately NOT
 *   rewritten to the `@md` contract: it is a cohesive, tested diff renderer
 *   (owned like a third-party visual library), and rewriting 5k lines of
 *   `p.theme.*` reads would risk the visual parity this move must preserve.
 *
 * `theme` passed by a caller is merged LAST, so an owner can override any
 * derived field (e.g. one semantic key) without touching the bridge.
 */
export const CodeDiff = (props: BoardProps): ReactElement => {
  const theme: ThemeInterface = useTheme();
  const zone = useMemo(() => codeZoneFromContract(theme), [theme]);

  return (
    <ThemeProvider theme={zone}>
      <BoardOnContract {...props} />
    </ThemeProvider>
  );
};

// The raw board and the board's public atoms stay available for consumers that
// own their palette explicitly (standalone use, exactly like the original).
export { Board } from './board/index.js';
export { Actions } from './components/Actions.js';
export { Chip, Toolbar, Legend } from './components/atoms.js';
export { Typography } from './components/styles.js';
export { defaultTheme, resolveTheme } from './styles/default.js';
export type { Theme, SemanticColor, SurfaceTheme } from './styles/types.js';
export type { BoardProps, BoardState, BoardConfig } from './board/types.js';
export type { Column, Row, Ribbon } from './model/index.js';

export default CodeDiff;
