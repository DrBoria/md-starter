// ── THE SHAPE OF ONE OBSERVATION ────────────────────────────────────────────
//
// A caller does not have to report a share ("six of ten items matched"); it can
// report the items it observed and let the arithmetic here turn the list into a
// number.
//
// `position` is where an item sits in its own sequence (a line number, a step
// index — anything monotone). `form` is what KIND of item it is (a construct, a
// tag, a label). Two items with the SAME form next to each other are one habit,
// not two of them: `runs.ts` discounts the tail of such a stretch.
//
// `Observation` doubles as the bare-position shorthand: a number is an item of
// unknown form at that position.

/** One observed item: a position, or `{ position, form }` with its kind. */
export type Observation =
	| number
	| {
			/** Monotone order of the item in its own sequence. */
			readonly position: number;
			/** The kind of the item; `null` means "unknown form". */
			readonly form: string | null;
	  };
