// How much horizontal room the middle of a diff board gets, by column count.
//
// This is the board's GEOMETRY, not a colour: it is computed from how many
// columns the pair has, and the board takes it as a prop — `@md-code/styles` knows
// nothing about it (README §5 keeps the contract to tokens and themes).

/** Gutter width in pixels, keyed by the number of columns on screen. */
export const GUTTERS: Record<number, number> = { 3: 220, 4: 300, 5: 380 };

/** The gutter a pair with `columns` columns gets; 3 is the narrowest layout. */
export const gutterFor = (columns: number): number => GUTTERS[columns] ?? GUTTERS[3];
