import { Surface } from "@md-code/components/surface";
import type { SurfaceProps } from "@md-code/components/surface";
import { reportPanelTheme } from "@md-code/styles/themes";
import React from "react";

/**
 * The report's card. Every raised box on a report screen is one step above the
 * page, so the paper is the panel zone (`styles/themes/zones/report.ts`): the
 * surface nests that zone around its own box and the page around it keeps the
 * report zone (README §6: one situation, one nested provider).
 *
 * The report's views say `Panel` instead of `Surface` and never name a theme —
 * this module is the only place the report's paper is decided, so a different
 * paper is one edit here, not seventeen.
 */
export const Panel = (props: Omit<SurfaceProps, "theme">) => <Surface theme={reportPanelTheme} {...props} />;
