import React from "react";

import { FilterChip, FilterLabel, FilterReset, FilterRow, FilterSlider, FilterValue, SortSelect, Toolbar } from "./styles.js";
import { SORTS } from "@md-code/sections/default/report/model/table.js";
import type { ReportSignal } from "@md-code/sections/default/report/model/types.js";

// The filter block under the search box: which kind, which comparison groups
// score above a floor, and in what order. It draws the state the screen holds —
// no filtering of its own.

/** One count per kind, as the payload reports them. */
export interface KindCount {
	value: string;
	count: number;
}

export interface FindingsToolbarProps {
	/** The kinds the filter offers, in reading order. */
	kinds: readonly string[];
	/** How many findings each kind has, by kind value. */
	byKind: readonly KindCount[];
	/** The comparison groups the run scored, in reading order. */
	signals: readonly ReportSignal[];
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The chosen kind, or `all`. */
	kind: string;
	onKind: (kind: string) => void;
	/** One floor per signal key: 0 means "do not filter on this group". */
	floors: Record<string, number>;
	onFloors: (floors: Record<string, number>) => void;
	/** The chosen order. */
	sort: string;
	onSort: (sort: string) => void;
	/** True when at least one dial differs from the default (a reset would change something). */
	dirty: boolean;
	onReset: () => void;
}

/** Kind chips, per-group floors, the order and the reset — one row each. */
export const FindingsToolbar = ({
	kinds,
	byKind,
	signals,
	statusOf,
	kind,
	onKind,
	floors,
	onFloors,
	sort,
	onSort,
	dirty,
	onReset,
}: FindingsToolbarProps) => {
	const kindChips: React.ReactNode[] = [
		<FilterChip key="all" $active={kind === "all"} onClick={() => onKind("all")}>
			all
		</FilterChip>,
	];
	for (const value of kinds) {
		const count = byKind.find((entry) => entry.value === value)?.count ?? 0;
		if (count === 0 && kind !== value) continue;
		kindChips.push(
			<FilterChip key={value} $active={kind === value} $status={statusOf(value)} onClick={() => onKind(value)}>
				{value} ({count})
			</FilterChip>,
		);
	}

	const floorControls: React.ReactNode[] = [];
	for (const signal of signals) {
		const status = statusOf(signal.key);
		floorControls.push(
			<label key={signal.key} htmlFor={`floor-${signal.key}`} style={{ display: "flex", alignItems: "center", gap: 5 }}>
				<FilterLabel $status={status}>{signal.short ?? signal.label}</FilterLabel>
				<FilterSlider
					id={`floor-${signal.key}`}
					type="range"
					min="0"
					max="1"
					step="0.05"
					value={floors[signal.key] ?? 0}
					$status={status}
					onChange={(event) => onFloors({ ...floors, [signal.key]: Number(event.target.value) })}
				/>
				<FilterValue $on={(floors[signal.key] ?? 0) > 0} $status={status}>
					{(floors[signal.key] ?? 0).toFixed(2)}
				</FilterValue>
			</label>,
		);
	}

	const sortOptions: React.ReactNode[] = [];
	for (const [value, label] of SORTS) {
		sortOptions.push(
			<option key={value} value={value}>
				{label}
			</option>,
		);
	}

	return (
		<Toolbar>
			<FilterRow>
				<FilterLabel>kind</FilterLabel>
				{kindChips}
			</FilterRow>
			<FilterRow>
				<FilterLabel>group ≥</FilterLabel>
				{floorControls}
			</FilterRow>
			<FilterRow>
				<FilterLabel>sort</FilterLabel>
				<SortSelect value={sort} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => onSort(event.target.value)} aria-label="sort findings">
					{sortOptions}
				</SortSelect>
				{dirty ? (
					<FilterReset onClick={onReset}>reset filters</FilterReset>
				) : null}
			</FilterRow>
		</Toolbar>
	);
};
