import React from 'react';
import { Badge } from '@md-code/components/badge';
import { Button } from '@md-code/components/button';
import { Zone } from '../components/theme-editor/Zone';
import {
  liquidGlassStatusTheme,
  vikingStatusTheme,
} from '../components/theme-editor/demoStatusTheme';

/**
 * NEGATIVE TYPE TESTS for the typed status mechanism.
 *
 * This file is never executed; it is compiled by `tsc --noEmit`. Every
 * `@ts-expect-error` below must suppress a REAL error — an unused directive is
 * reported as TS2578, which makes this file the proof that the checks work.
 *
 * Compile: tsc --noEmit --moduleResolution bundler --module esnext -p tsconfig.json
 */

/* ------------------------------------------------------------------ */
/* (c) VALID keys compile everywhere they are legal                    */
/* ------------------------------------------------------------------ */

export const validAppWideStatuses = (
  <>
    {/* app-wide DefaultTheme = union of every theme's keys */}
    <Badge $status="approval">Approval</Badge>
    <Badge $status="ok">Ok</Badge>
    <Badge $status="pending">Pending</Badge>
    <Button text="Negative" tone="negative" />
    <Button text="Active" tone="active" />
    <Button text="Passive" tone="passive" />
  </>
);

export const validVikingZone = (
  <Zone
    theme={vikingStatusTheme}
    render={(z) => (
      <>
        <z.Badge $status="approval">Approval</z.Badge>
        <z.Badge $status="failed">Failed</z.Badge>
        <z.Button text="Warning" tone="warning" />
        <z.Button text="Help" tone="help" />
      </>
    )}
  />
);

export const validLiquidGlassZone = (
  <Zone
    theme={liquidGlassStatusTheme}
    render={(z) => (
      <>
        <z.Badge $status="ok">Ok</z.Badge>
        <z.Badge $status="error">Error</z.Badge>
        <z.Badge $status="pending">Pending</z.Badge>
        <z.Button text="Negative" tone="negative" />
      </>
    )}
  />
);

/* ------------------------------------------------------------------ */
/* (a) Button tone with a key absent from the app theme -> ERROR       */
/* ------------------------------------------------------------------ */

export const invalidAppWideTone = (
  // @ts-expect-error - 'doesNotExist' is not a key of any theme's status map
  <Button text="Bad" tone="doesNotExist" />
);

export const invalidAppWideBadge = (
  // @ts-expect-error - 'doesNotExist' is not a key of any theme's status map
  <Badge $status="doesNotExist">Bad</Badge>
);

/* ------------------------------------------------------------------ */
/* (b) Per-zone narrowing: a liquidGlass-only key in a viking zone      */
/*     (and a viking-unknown key in a liquidGlass zone) -> ERROR        */
/* ------------------------------------------------------------------ */

export const invalidLiquidGlassKeyInVikingZone = (
  <Zone
    theme={vikingStatusTheme}
    render={(z) => (
      // @ts-expect-error - 'ok' exists only in the liquidGlass theme
      <z.Badge $status="ok">Ok</z.Badge>
    )}
  />
);

export const invalidLiquidGlassToneInVikingZone = (
  <Zone
    theme={vikingStatusTheme}
    render={(z) => (
      // @ts-expect-error - 'pending' exists only in the liquidGlass theme
      <z.Button text="Pending" tone="pending" />
    )}
  />
);

export const invalidUnknownKeyInLiquidGlassZone = (
  <Zone
    theme={liquidGlassStatusTheme}
    render={(z) => (
      // @ts-expect-error - 'doesNotExist' exists in no theme
      <z.Badge $status="doesNotExist">Bad</z.Badge>
    )}
  />
);
