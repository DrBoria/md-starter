// ── THE NAMES A SIGNATURE LANE IS ABOUT ─────────────────────────────────────
//
// Every character range a lane is about, from the pair's own name sites. The lane's
// OWN ID says what it compares — `same:param:e`, `same:name-word`, `same:prop:name` —
// so a lane underlines the kind of name it is about and nothing else. Nothing is
// searched for in the text: `column` is what the parser reported.

import type { PairRange, ReportNameSite, ReportPair, ReportPairConnection } from "@md-code/sections/default/report/model/types.js";
import { textOf } from "@md-code/sections/default/report/model/pair/text.js";

/** A range while it is being paired: it also carries what makes two ranges the same name. */
interface PendingRange extends PairRange {
	name: string;
	key: string;
}

/**
 * Every character range of the names this lane compares, both sides, with twins.
 *
 * A name is painted WHOLE only when both sides declare it (`common`); a lane named
 * after ONE name (`same:param:min`) marks only that name's ranges; a lane with no
 * name in its id (a whole-row category lane) marks every name of its kind.
 */
export const nameRangesOf = (pair: ReportPair | null | undefined, conn: ReportPairConnection): PairRange[] => {
	const names = pair?.analysis?.signature?.names ?? null;
	if (names === null) return [];
	const common = new Set(names.common ?? []);
	// The words are compared lowercased (that is how the two names were scored), so
	// the words painted are looked up lowercased too: `Plain` IS `plain`, and a name
	// whose every word corresponds paints as ONE range over the whole name.
	const sharedWords = new Set((names.words?.common ?? []).map((word) => String(word).toLowerCase()));
	const parts = String(conn.connectionId ?? "").split(":");
	const kind: string | undefined = parts[1];
	const rest = parts.slice(2);
	// A lane named after ONE name (`same:param:min`, `same:prop:actions`) marks ONLY
	// that name's ranges — hovering `min` must light the `min` lane, not whichever
	// param lane happens to be first. A lane with NO name in its id (a whole-row
	// category lane) marks every name of its kind on the rows it joins.
	const only = rest.join(":") || null;
	const out: PendingRange[] = [];

	// THE TEXT OF A ROW, by column and line: what follows a name is what tells two
	// `type` properties apart (`"dom-action"` vs `"domResponse"`).
	const textAt = (column: number, line: string | number): string => {
		const row = (pair?.rows ?? []).find((entry) => String(entry.cells?.[column]?.no) === String(line));

		return textOf(row?.cells?.[column]) ?? "";
	};
	// WHAT MAKES TWO RANGES THE SAME NAME, not merely the same word: a property carries its
	// VALUE, everything else carries the name alone. Without the value every `type:` of a
	// block is one name, and the duplicate a reader points at is picked by luck.
	const keyOf = (column: number, line: string | number, from: number, to: number, name: string): string => {
		if (kind !== "prop") return String(name);
		const value = /^\s*:\s*([^,}]*)/.exec(textAt(column, line).slice(to))?.[1]?.trim() ?? "";

		return `${name}\u0000${value}`;
	};

	const push = (
		end: { readonly column: string },
		line: string | number,
		from: number,
		to: number,
		name: string,
	): void => {
		out.push({
			column: String(end.column),
			line: String(line),
			from,
			to,
			name: String(name),
			key: keyOf(Number(end.column), line, from, to, name),
		});
	};
	// WHAT the lane is about, as a range: the declaration form (`function`, `get`,
	// `() =>`) for a function, the word itself for everything else. The position
	// comes with the site — the view never looks for it in the row.
	const rangeOf = (site: ReportNameSite): { line: number; from: number; to: number } => {
		const head = kind === "function" ? site.head : null;
		if (head) return { line: head.line, from: head.column - 1, to: head.columnEnd };

		return { line: site.line, from: site.column - 1, to: site.column - 1 + String(site.name).length };
	};

	for (const end of conn.ends) {
		const column = Number(end.column);
		const sites = names.byColumn?.[column] ?? [];
		const words = names.byColumnWords?.[column] ?? [];
		for (const item of end.items) {
			const line = Number(item);
			if (kind === "name-word") {
				for (const word of words) {
					if (word.line !== line || !sharedWords.has(String(word.name).toLowerCase())) continue;
					push(end, item, word.column - 1, word.column - 1 + String(word.name).length, word.name);
				}

				continue;
			}
			for (const site of sites) {
				if (site.line !== line) continue;
				if (!common.has(site.name)) continue;
				if (kind !== undefined && kind !== "name-word" && site.kind !== kind) continue;
				if (only !== null && site.name !== only) continue;
				const range = rangeOf(site);
				// A declaration form on another row than the id (a multi-line head) is not
				// this id's range: the lane names rows, and only this row's own form paints.
				if (range.line !== line) continue;
				push(end, item, range.from, range.to, site.name);
			}
		}
	}

	// ONE DUPLICATE PER RANGE. Two ranges with the same KEY are the same name written on
	// the two sides, so each is the other's twin — and a hover can light exactly that,
	// instead of the row, the lane, or the first name that happens to match.
	const byKey = new Map<string, PendingRange[]>();
	for (const range of out) {
		const list = byKey.get(range.key) ?? [];
		list.push(range);
		byKey.set(range.key, list);
	}
	const pairEach = (ranges: readonly PendingRange[]): void => {
		// A name written twice on one side (`type: "domResponse"` in both catch blocks) is
		// still one pair per occurrence: take each side in order and pair them off.
		const sides = new Map<string, PendingRange[]>();
		for (const range of ranges) {
			const side = sides.get(range.column) ?? [];
			side.push(range);
			sides.set(range.column, side);
		}
		const columns = [...sides.keys()];
		if (columns.length < 2) return;
		const left = sides.get(columns[0] ?? "") ?? [];
		const right = sides.get(columns[1] ?? "") ?? [];
		for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
			const a = left[index];
			const b = right[index];
			if (a === undefined || b === undefined) continue;
			a.twin = { column: b.column, line: b.line, from: b.from, to: b.to };
			b.twin = { column: a.column, line: a.line, from: a.from, to: a.to };
		}
	};
	for (const list of byKey.values()) pairEach(list);
	// SECOND PASS: BY NAME, IN ORDER. `text: \`Dragged …\`` and `text: \`Scrolled …\`` are the
	// same property twice with different values — the value cannot pair them, but their
	// position in the object can. Without this the duplicate was simply not shown.
	const byName = new Map<string, PendingRange[]>();
	for (const range of out) {
		if (range.twin !== undefined) continue;
		const list = byName.get(range.name) ?? [];
		list.push(range);
		byName.set(range.name, list);
	}
	for (const list of byName.values()) pairEach(list);

	return out.map(({ column, line, from, to, twin }) =>
		twin === undefined ? { column, line, from, to } : { column, line, from, to, twin },
	);
};
