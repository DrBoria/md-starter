// What this report hands the section that the section cannot know: the words it
// puts under a pair's code, the mode a pair opens on, the signature line of the
// legend, and the board of a pair whose comparison is a LINK TABLE (this
// report's pairs name their lanes; they carry no correspondence lines).

import { SIGNALS } from "@md-code/entities-uniqueness/report/errorTypes/vocabulary/labels.js";
import {
	buildPairBoard,
	type PairEngine,
	type PairNote,
	type ReportDecision,
	type ReportPair,
} from "@md-code/sections/report";
import { percent } from "@md-code/utils/format";

/** What the terminal prints for the two sides of a pair. */
export const CLI_NOTE = "what the terminal prints for this pair";

/**
 * The tab that best explains WHY the two entities are connected: the signal with
 * the most semantic links (the ribbons), tie-broken by the applied signal score.
 * An alias pair has only an inheritance link, so it opens on Inheritance — not on
 * an empty Properties tab that shows "0%" and no ribbon.
 */
export const defaultMode = (pair: ReportPair | undefined, decision: ReportDecision | null | undefined): string => {
	const signals = decision?.signals ?? [];
	const scoreOf = (key: string): number => {
		const signal = signals.find((item) => item.key === key);

		return signal && signal.applied !== false ? (signal.score ?? 0) : 0;
	};

	let best = SIGNALS[0].key;
	let bestRank = -1;
	for (const item of SIGNALS) {
		const rank = (pair?.links?.[item.key]?.length ?? 0) * 1000 + scoreOf(item.key);
		if (rank > bestRank) {
			bestRank = rank;
			best = item.key;
		}
	}

	return best;
};

/** A 0..1 score as this report writes it: whole percents, 1 reads 100. */
export const percentOf = (value: number): string => String(Math.round((Number.isFinite(value) ? value : 0) * 100));

/** The signature line of the legend: the name tokens both entities are built from. */
export const signatureNote = (pair: ReportPair | undefined): PairNote | null => {
	const name = pair?.analysis?.signature?.name;
	if (!name) return null;
	const common = name.common ?? [];

	return {
		title: "tokens both names share",
		body: `name ${percent(name.score ?? 0, { sign: true })}${common.length > 0 ? ` (${common.join(" + ")})` : ""}`,
	};
};

/**
 * The pair engine: the two-column board of the signal's own link table.
 *
 * Entities are compared as types, so a pair's middle column is the lane of the
 * table the signal scored — no snapshot tree, no control-flow strip.
 */
export const engine: PairEngine = {
	board: buildPairBoard,
};
