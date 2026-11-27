import type { RibbonTextAnchor } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
/** A mark carrying the identity the model gave it, before duplicates resolve.
 *  `duplicate` is mutable here: pairing writes the twin into the mark itself. */
export interface KeyedMark extends Omit<RibbonTextAnchor, "duplicate"> {
	readonly name: string;
	readonly key?: string;
	duplicate?: { column: string; line: string; from: number; to: number };
}

const dupOf = (mark: RibbonTextAnchor): { column: string; line: string; from: number; to: number } => ({
	column: mark.column,
	line: mark.line,
	from: mark.from,
	to: mark.to,
});

/** Pair the k-th occurrence on one side with the k-th on the other, for one group. */
const pairSides = (group: readonly KeyedMark[]): void => {
	const sides = new Map<string, KeyedMark[]>();
	for (const mark of group) {
		const list = sides.get(mark.column) ?? [];
		list.push(mark);
		sides.set(mark.column, list);
	}
	const [first, second] = [...sides.values()];
	if (first === undefined || second === undefined) return;
	for (let index = 0; index < Math.min(first.length, second.length); index += 1) {
		const a = first[index];
		const b = second[index];
		if (!a || !b) continue;
		a.duplicate = dupOf(b);
		b.duplicate = dupOf(a);
	}
};

const groupBy = (marks: readonly KeyedMark[], keyOf: (mark: KeyedMark) => string): Map<string, KeyedMark[]> => {
	const groups = new Map<string, KeyedMark[]>();
	for (const mark of marks) {
		const key = keyOf(mark);
		const list = groups.get(key) ?? [];
		list.push(mark);
		groups.set(key, list);
	}
	return groups;
};

/** Resolve duplicates: by KEY first (identity), then by NAME for what is left. */
export const pairTwins = (marks: readonly KeyedMark[]): RibbonTextAnchor[] => {
	for (const group of groupBy(marks, (m) => m.key ?? m.name).values()) pairSides(group);
	const unpaired = marks.filter((m) => m.duplicate === undefined);
	for (const group of groupBy(unpaired, (m) => m.name).values()) pairSides(group);
	return marks.map(({ column, line, from, to, duplicate }) =>
		duplicate === undefined ? { column, line, from, to } : { column, line, from, to, duplicate },
	);
};

const columnIndex = (columns: readonly string[], id: string): number => {
	const index = columns.indexOf(id);
	return index === -1 ? 0 : index;
};
export { columnIndex };
