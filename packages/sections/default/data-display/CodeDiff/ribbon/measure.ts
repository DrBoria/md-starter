/**
 * ── RIBBON GEOMETRY ────────────────────────────────────────────────────────
 *
 * Pure math, scene-graph free. A ribbon names row ids; this measures their real
 * boxes and returns closed filled bands + connectors. A connector ALWAYS spans
 * two measured row boxes — its ends never leave their rows. When a corridor is
 * crowded, the POSITION hook shifts the flat middle (waist) down between rows;
 * the caption rides the plateau, so text and road never separate.
 */
export { LABEL_THICKNESS, CAPTION_MIN } from "./measure/constants.js";
export type { RibbonColumnBox } from "./measure/boxes.js";
export { measureRibbon } from "./measure/synthesize.js";
export type { MeasureArgs } from "./measure/connectors.js";
