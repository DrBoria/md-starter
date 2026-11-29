/**
 * ── RIBBON MODEL HELPERS ───────────────────────────────────────────────────
 *
 * Pure display math the owner's domain uses to turn semantic facts into ribbons:
 * locate a name in the rows, pair each range with its duplicate, resolve links
 * into ribbons, and group consecutive rows into one ribbon. No DOM, no colour.
 */
export type { MarkCell, MarkRow, MemberLinkEnd, MemberLink } from "./model/types";
export { cellText, normRowText, pairText } from "./model/text";
export type { RowTexts } from "./model/text";
export type { SegmentPair, Segment } from "./model/segments";
export { segmentPairs, pairLinesByText } from "./model/segments";
export { rangeOf, locate } from "./model/locate";
export type { Located, LocateArgs } from "./model/locate";
export type { KeyedMark } from "./model/keys";
export { pairTwins } from "./model/keys";
export { rowTextsOf, resolveLanes } from "./model/lanes";
