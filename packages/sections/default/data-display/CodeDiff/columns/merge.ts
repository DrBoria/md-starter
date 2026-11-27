import { normRowText } from "@md-code/sections/default/data-display/CodeDiff/ribbon/model.js";
import type { Column } from "./types.js";
import type { Row, RowId } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type {
	Ribbon,
	RibbonEnd,
	RibbonTextAnchor,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";

/**
 * ── THE MERGE LAW (generic column/row display, tab-agnostic) ───────────────
 *
 * In EVERY column of the board — code, snapshots, match, AST tree, any tab, any
 * consumer — ADJACENT rows whose NORMALIZED TEXT is 100% identical collapse into
 * ONE displayed row. 99%-similar is different: it never merges. The rule is keyed
 * ONLY on row-text identity (`normRowText` from the pairing model — the same
 * whitespace normalization the ribbon glue law uses) plus adjacency. It knows
 * nothing about a tab, a report or semantics — exactly like the pairing law.
 *
 * This is a DISPLAY law, not a pairing one: ribbon chains keep their own ids and
 * their own gluing semantics (see `ribbon/model.ts`). A merged row only records
 * the member row ids it stands for, and downstream display (ribbon ends, the
 * gutter range) maps any member onto the merged row it folded into. The function
 * lives here, in the column model, so every consumer of the board gets the SAME
 * behaviour from ONE place.
 */

/** A displayed row that may stand for several adjacent, text-identical rows. */
export interface MergedRow extends Row {
	/** Every source row id this displayed row represents, in source order. The
	 *  first is the merged row's own `id`, so an end naming it needs no mapping. */
	readonly memberIds: readonly RowId[];
}

/** The text a row is compared on: its plain text, or its explicit spans joined.
 *  Whatever the owner hands us, the pair comparison is on the rendered text. */
const textOf = (row: Row): string => row.text ?? (row.spans ?? []).map((span) => span.text).join("");

/** The gutter label for a merged row: the first line number, or a truthful
 *  `first–last` range when the members carry numeric plates. */
const plateRangeOf = (members: readonly Row[]): string | undefined => {
	const plates = members
		.map((row) => row.plate)
		.filter((plate): plate is string => plate !== undefined && plate !== "");
	const first = plates[0];
	const last = plates[plates.length - 1];
	if (first === undefined) return undefined;
	if (plates.length === 1 || first === last) return first;
	const low = Number(first);
	const high = Number(last);
	return Number.isFinite(low) && Number.isFinite(high) ? `${first}–${last}` : first;
};

/** The display rows of one column: adjacent rows with identical normalized text
 *  folded into one `MergedRow`. Rows with NO text are never merged (there is no
 *  content to deduplicate); a text change always starts a new display row. */
export const mergeRows = (rows: readonly Row[]): readonly MergedRow[] => {
	const out: MergedRow[] = [];
	let run: Row[] = [];
	const flush = (): void => {
		const head = run[0];
		if (head === undefined) return;
		const plate = plateRangeOf(run);
		out.push({ ...head, memberIds: run.map((row) => row.id), ...(plate === undefined ? {} : { plate }) });
		run = [];
	};
	for (const row of rows) {
		const previous = run[run.length - 1];
		const text = normRowText(textOf(row));
		if (previous !== undefined && text !== "" && normRowText(textOf(previous)) === text) {
			run.push(row);
			continue;
		}
		flush();
		run = [row];
	}
	flush();
	return out;
};

/** Apply the merge law to every column that carries rows. */
export const mergeColumns = (columns: readonly Column[]): readonly Column[] =>
	columns.map((column) => (column.rows === undefined ? column : { ...column, rows: mergeRows(column.rows) }));

/** The member → merged-row mapping (keyed `column::id`), read from already-merged
 *  rows. Ribbon ends written against a member row resolve through this to the
 *  displayed row that absorbed it. */
export const rowAliases = (columns: readonly Column[]): ReadonlyMap<string, RowId> => {
	const aliases = new Map<string, RowId>();
	for (const column of columns) {
		for (const row of column.rows ?? []) {
			const members = (row as Partial<MergedRow>).memberIds;
			if (members === undefined) continue;
			for (const id of members) aliases.set(`${column.id}::${String(id)}`, row.id);
		}
	}
	return aliases;
};

const aliasOf = (aliases: ReadonlyMap<string, RowId>, column: string, id: RowId): RowId =>
	aliases.get(`${column}::${String(id)}`) ?? id;

const dedupe = (ids: readonly RowId[]): RowId[] => {
	const seen = new Set<string>();
	const out: RowId[] = [];
	for (const id of ids) {
		const key = String(id);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(id);
	}
	return out;
};

const remapEnd = (aliases: ReadonlyMap<string, RowId>, end: RibbonEnd): RibbonEnd => {
	const rows = dedupe(end.rows.map((id) => aliasOf(aliases, end.column, id)));
	if (end.gap === undefined) return { column: end.column, rows };
	const gap = {
		...(end.gap.after === undefined ? {} : { after: aliasOf(aliases, end.column, end.gap.after) }),
		...(end.gap.before === undefined ? {} : { before: aliasOf(aliases, end.column, end.gap.before) }),
	};
	return { column: end.column, rows, gap };
};

const remapAnchor = (aliases: ReadonlyMap<string, RowId>, anchor: RibbonTextAnchor): RibbonTextAnchor => {
	const duplicate = anchor.duplicate;
	return {
		...anchor,
		line: String(aliasOf(aliases, anchor.column, anchor.line)),
		...(duplicate === undefined
			? {}
			: { duplicate: { ...duplicate, line: String(aliasOf(aliases, duplicate.column, duplicate.line)) } }),
	};
};

/** Map every ribbon end / text anchor that named a member row onto the merged
 *  displayed row. Chains keep their ids and their own gluing — only WHERE they
 *  point changes, so downstream measurement/hover see the merged rows. */
export const remapRibbons = (ribbons: readonly Ribbon[], aliases: ReadonlyMap<string, RowId>): readonly Ribbon[] =>
	ribbons.map((ribbon) => ({
		...ribbon,
		ends: ribbon.ends.map((end) => remapEnd(aliases, end)),
		...(ribbon.anchors === undefined ? {} : { anchors: ribbon.anchors.map((anchor) => remapAnchor(aliases, anchor)) }),
	}));

export interface DisplayBoard {
	readonly columns: readonly Column[];
	readonly ribbons: readonly Ribbon[];
}

/** The ONE place the display merge is applied to a board's data: merge each
 *  column's rows, then map the ribbons' ends/anchors onto the merged rows. */
export const mergeBoard = (columns: readonly Column[], ribbons: readonly Ribbon[]): DisplayBoard => {
	const merged = mergeColumns(columns);
	return { columns: merged, ribbons: remapRibbons(ribbons, rowAliases(merged)) };
};
