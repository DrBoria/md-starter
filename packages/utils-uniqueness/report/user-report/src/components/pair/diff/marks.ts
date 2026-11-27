"use strict";

import { INK } from "@md-code/report-shared/syntax";
import { nameEvidence } from "@md-code/utils-uniqueness/report/user-report/src/components/pair/lenses.js";
import { textOf } from "@md-code/utils-uniqueness/report/user-report/src/components/pair/model.js";

// Prism says what a piece of text IS (`keyword`, `string`), this table says what
// it looks like. INK is owned by @md-code/report-shared/syntax (one declaration
// shared with eu/cu).
const inkOf = (type) => INK[type] ?? undefined;

// Every mark is a COLUMN RANGE the data already located — `site.column` for a
// whole name, `word.column` for a shared word of a long function name. The view
// never searches the line for a substring; it paints `[from,to)` at a column and
// stops. `byColumnWords[column]` is always an array, and one name can contribute
// 1 word or several.
const marksOf = (row, column, pair, chosen) => {
	const cell = row.cells?.[column];
	if (!cell) return [];

	// A row is addressed by its ID (its line number), never by comparing rows.
	const id = String(cell.no ?? "");
	const { byColumn, byColumnWords, matched } = nameEvidence(pair);
	const marks = [];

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

// The adapter produces plain ITEMS — one per real line — and nothing else. It
// does not fold, does not hide, does not know the word "fold": the board hides
// whatever takes no part in a connection and folds those runs itself.
const columnOf = (list, index, total, pair, chosen, paint = true, marksAt = null, notesAt = null) => ({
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
			const id = String(row.cells[index].no);

			return {
				// The id is the LINE NUMBER of this column — the address a connection names.
				id,
				plate: String(row.cells[index].no),
				text: textOf(row.cells[index]),
				// THIS row's own tone, when it breaks the lane it belongs to (`pixels` in a
				// parameter list). No row wash: ribbons + word marks show the comparison.
				tone: pair?.rowTones?.[index]?.[id],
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
						: [...(marksAt(row.cells[index].no) ?? []), ...(paint ? marksOf(row, index, pair, chosen) : [])],
				// The numbers the tab counts with. A RELATIVE position inside the row: the
				// board draws it above the character it stands over, never as a column.
				notes: notesAt === null ? [] : notesAt(id),
			};
		}),
});

export { inkOf, marksOf, columnOf };
