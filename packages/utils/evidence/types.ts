// ── THE SHAPE OF ONE OBSERVATION ────────────────────────────────────────────
//
// A matcher does not report a share ("60% of the calls matched"); it reports
// the observations it made. Each observation is an ordered, typed piece of
// evidence, and the arithmetic below turns that list into a number.
//
// `position` is the order the observation appears in (a line number, a step
// index — anything monotone). `form` is what KIND of observation it is (a
// construct, a kind label, a tag). Two observations with the SAME form next to
// each other are one habit, not two facts: `runs.ts` discounts them.

// `Observation` doubles as the bare-position shorthand: a number is an
// observation of unknown form at that position.

/** One matched observation: a position, or `{ position, form }` with its kind. */
export type Observation = number | {
	/** Monotone order of the observation in its own sequence. */
	readonly position: number;
	/** The kind of observation; `null` means "unknown form". */
	readonly form: string | null;
};

/**
 * Knobs for the run-decay arithmetic. `runDecay` is the geometric factor one
 * step of a same-form run loses; absent, the module's default applies.
 *
 * Both spellings are accepted so a caller that still passes the historical
 * UPPER_SNAKE `RUN_DECAY` keeps working: the generic core reads
 * `RUN_DECAY` first, then `runDecay`, then its own default. When both are
 * present the UPPER_SNAKE value wins.
 */
export interface RunOptions {
	readonly RUN_DECAY?: number;
	readonly runDecay?: number;
}

/** Back-compat alias: the run arithmetic's knobs, under its historical name. */
export type MassOptions = RunOptions;

/** One row of a per-group breakdown: how sure it is, and how many items it had. */
export interface WeightedRow {
	/** The row's own confidence, in [0, 1]. */
	readonly confidence: number;
	/** How many items the row counted. */
	readonly count: number;
}
