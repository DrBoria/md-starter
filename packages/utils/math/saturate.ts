// ── SATURATION ──────────────────────────────────────────────────────────────
//
// `1 - (1 - weight)^count`: one match never reaches certainty and every further
// match adds less than the previous one. Domain-blind — `weight` is any number
// in [0, 1] and `count` any (possibly fractional) amount of matches.
//
// The folder stands alone on purpose: the one clamp below is spelled out here
// instead of reaching for `./clamp.js`, so this file can be lifted out of the
// package as it is.

/** `1 - (1 - weight)^count`: each further match adds less than the previous one. */
const saturate = (count: number, weight: number): number =>
	1 - Math.pow(1 - Math.max(0, Math.min(1, weight)), Math.max(0, count));

export { saturate };
