/**
 * ── RIBBON MODEL HELPERS ───────────────────────────────────────────────────
 *
 * Pure display math the owner's domain uses to turn semantic facts into ribbons:
 * locate a name in the rows, pair each range with its duplicate, resolve links
 * into ribbons, and group consecutive rows into one ribbon. No DOM, no colour.
 */
export type { MarkCell, MarkRow, MemberLinkEnd, MemberLink } from "./model/types.js";
export { cellText, normRowText, pairText } from "./model/text.js";
export type { RowTexts } from "./model/text.js";
export type { SegmentPair, Segment } from "./model/segments.js";
export { segmentPairs, pairLinesByText } from "./model/segments.js";
export { rangeOf, locate } from "./model/locate.js";
export type { Located, LocateArgs } from "./model/locate.js";
export type { KeyedMark } from "./model/keys.js";
export { pairTwins } from "./model/keys.js";
export { rowTextsOf, resolveLanes } from "./model/lanes.js";
