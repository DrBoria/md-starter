// Reference resolution in the VALUE tree.
//
// `{ settings: SHARED_SETTINGS }` names a variable; the VALUE is what it points
// at. Two wrappers around the SAME imported constant hold identical values (a
// real duplicate); wrappers around DIFFERENT constants do not. A reference that
// cannot be resolved (a function here) is NOT a value and must never match by
// its ref name.

import { SHARED_SETTINGS, OTHER_SETTINGS } from "./resolution-shared";

const readList = () => [];
const readOne = () => null;

// Wrappers over the SAME imported const under different key names.
export const WRAP_SAME_A = { settings: SHARED_SETTINGS };
export const WRAP_SAME_B = { config: SHARED_SETTINGS };

// Wrappers over DIFFERENT imported consts.
export const WRAP_DIFF_A = { settings: SHARED_SETTINGS };
export const WRAP_DIFF_B = { settings: OTHER_SETTINGS };

// Shorthand references to FUNCTIONS: unresolvable, so no value evidence.
export const ROUTER_REFS_A = { list: readList, get: readOne };
export const ROUTER_REFS_B = { list: readOne, get: readList };

// Renamed ref-only trees: positional pairing must not invent a copy.
export const REF_POS_A = { alpha: readList, beta: readOne };
export const REF_POS_B = { gamma: readOne, delta: readList };

// Real values mixed with an unresolvable reference: only real values count.
export const MIXED_A = { count: 3, items: [1, 2], make: readList };
export const MIXED_B = { total: 3, list: [1, 2], build: readOne };

// Two real value leaves only: never enough mass for the identical fast path.
export const TWO_A = { one: 1, two: 2, run: readList };
export const TWO_B = { uno: 1, dos: 2, go: readOne };

// A self-reference must terminate: the cycle guard leaves it unresolved while
// the real values still build.
export const CYCLE_A = { label: "cycle", count: 3, flag: true, self: CYCLE_A };
