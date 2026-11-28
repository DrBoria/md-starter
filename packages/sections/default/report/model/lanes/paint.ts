// ── WHAT A ROW IS PAINTED WITH ──────────────────────────────────────────────
//
// The paint of ONE row and ONE column of rows: the declared names this row was
// given a lane for, the payload's own ranges, and the numbers the tab counts
// with. Every range here was located by the DATA (`site.column`, `word.column`);
// nothing searches a line for a substring, and no row is compared with another.
//
// The column itself is a plain list of items: it does not fold, does not hide,
// does not know the word "fold" — the board hides what takes no part in a
// connection and folds those runs itself.

import type {
	ReportNameSite,
	ReportPair,
	ReportPairCell,
	ReportPairRow,
} from "@md-code/sections/default/report/model/types.js";
import type { PaintedColumn, PaintedMark, PaintedNote } from "@md-code/sections/default/report/model/pair/marks.js";
import { textOf } from "@md-code/sections/default/report/model/pair/text.js";

// ── THE MARK PAINT OF ONE ROW, AND ONE COLUMN OF ROWS ───────────────────────
//
// Every mark is a COLUMN RANGE the data already located — `site.column` for a
// whole name, `word.column` for a shared word of a long function name. The view
// never searches the line for a substring; it paints `[from,to)` at a column and
// stops. A row is addressed by its ID (its line number), never by comparing rows.

/**
 * The standing marks of one row: the shared words of the two names painted by their
 * own COLUMNS, and every name this row was given a lane for.
 */
export const marksOf = (
	row: ReportPairRow,
	column: number,
	pair: ReportPair | null | undefined,
	chosen: ReadonlySet<string>,
): PaintedMark[] => {
	const cell = row.cells?.[column];
	if (!cell) return [];

	// A row is addressed by its ID (its line number), never by comparing rows.
	const id = String(cell.no ?? "");
	const { byColumn, byColumnWords, matched } = nameEvidence(pair);
	const marks: PaintedMark[] = [];

	// Shared words of the two names: painted by their own COLUMNS, on both sides,
	// whatever syntax declared the name (`function`, `prop`, `var-decl`).
	for (const word of byColumnWords[column] ?? []) {
		if (word.line === cell.no) marks.push({ from: word.column - 1, to: word.column - 1 + word.name.length });
	}

	for (const site of byColumn[column] ?? []) {
		// A name is painted WHOLE only when the DATA gave it a lane. A name of one side alone
		// is painted by the WORDS it shares (`create` + `Adapter`), never as a match it does
		// not have — `entries` on a row with no `entries` on the other side is not one.
		if (!matched.includes(site.name)) continue;
		// Any other name is painted whole, and only when the DATA put this id into a
		// connection — the id is what decides.
		if (String(site.line) !== id || !chosen.has(`${column}\u0000${id}`)) continue;
		// A FUNCTION lane is about the form (`function`, `get`, `() =>`), not about the
		// name it binds — the name has a lane of its own (`function names`) and is
		// painted by its words. So the range painted here is the one the site hands
		// over, and the name is never the stand-in for it.
		if (site.head) {
			if (String(site.head.line) === id) marks.push({ from: site.head.column - 1, to: site.head.columnEnd });

			continue;
		}
		marks.push({ from: site.column - 1, to: site.column - 1 + site.name.length });
	}

	return marks;
};

/** The name evidence of a pair, as one accessor — the marks and the lenses cannot drift. */
export const nameEvidence = (
	pair: ReportPair | null | undefined,
): {
	common: readonly string[];
	matched: readonly string[];
	words: readonly string[];
	sites: { left: readonly ReportNameSite[]; right: readonly ReportNameSite[] };
	byColumn: readonly (readonly ReportNameSite[])[];
	byColumnWords: readonly (readonly ReportNameSite[])[];
} => {
	const names = pair?.analysis?.signature?.names ?? null;

	// `words` is what the function NAMES share (`resolve`, `element`): the same
	// evidence the caption prints, so the words it names are the words painted.
	return {
		common: names?.common ?? [],
		// The names that HAVE a lane on both sides (same kind, both directions). `common`
		// is only "declared by both" — `entries` is a property on one side and a parameter
		// on the other, and painting it claimed a match no ribbon draws.
		matched: names?.matched ?? names?.common ?? [],
		words: names?.words?.common ?? [],
		// Which COMMON names are declared on a row, and where: the lenses join this with
		// the row's own line numbers.
		sites: { left: names?.sites?.left ?? [], right: names?.sites?.right ?? [] },
		// Name positions by COLUMN INDEX (the data layer provides it); consumers
		// that must not know left/right use this.
		byColumn: names?.byColumn ?? [names?.sites?.left ?? [], names?.sites?.right ?? []],
		// Shared words of each function name, with COLUMNS. Always an array; one
		// long name can hold 1 shared word or several.
		byColumnWords: names?.byColumnWords ?? [names?.wordSites?.left ?? [], names?.wordSites?.right ?? []],
	};
};

/**
 * The adapter produces plain ITEMS — one per real line — and nothing else. It
 * does not fold, does not hide, does not know the word "fold": the board hides
 * whatever takes no part in a connection and folds those runs itself.
 */
export const columnOf = (
	list: readonly ReportPairRow[],
	index: number,
	total: number,
	pair: ReportPair | null | undefined,
	chosen: ReadonlySet<string>,
	paint = true,
	marksAt: ((line: string | number | undefined) => readonly PaintedMark[]) | null = null,
	notesAt: ((id: string) => readonly PaintedNote[]) | null = null,
): PaintedColumn => ({
	id: String(index),
	kind: "items",
	// Mirror the RIGHT HALF of the columns (their numbers on the outer edge): works
	// for any N — 2 columns mirror index 1, 4 columns mirror 2 and 3.
	mirrored: index >= Math.ceil(total / 2),
	// A COLUMN LISTS ITS OWN LINES. The pair's rows carry one cell per side, and a row
	// written only on the other side has no cell here: listing it anyway put empty rows in
	// the column — after a fold was opened the left column was half blank, the board was
	// twice as tall as the code, and the rows a lane names fell out of the mounted window,
	// so the lanes never reached the last column.
	items: list
		.filter((row) => row.cells?.[index] != null)
		.map((row) => {
			// The filter above guarantees the cell; the type cannot carry that through.
			const cell = row.cells?.[index] as ReportPairCell;
			// The id is the LINE NUMBER of this column — the address a connection names.
			const id = String(cell.no);

			return {
				id,
				plate: String(cell.no),
				text: textOf(cell),
				// THIS row's own tone, when it breaks the lane it belongs to (`pixels` in a
				// parameter list). No row wash: ribbons + word marks show the comparison.
				tone: pair?.rowTones?.[index]?.[id] as string | undefined,
				// `paint: false` is the AST board: it shows AST structure only, so names that
				// belong to the signature group are not marked there. `marksAt` is the payload's
				// own ranges (the construct a structure/flow lane is about) — and the declared
				// names are painted on TOP of them: a shared name is a duplicate in every
				// tab, not only in the signature one.
				marks:
					marksAt === null
						? paint
							? marksOf(row, index, pair, chosen)
							: []
						: [...marksAt(cell.no), ...(paint ? marksOf(row, index, pair, chosen) : [])],
				// The numbers the tab counts with. A RELATIVE position inside the row: the
				// board draws it above the character it stands over, never as a column.
				notes: notesAt === null ? [] : notesAt(id),
			};
		}),
});
