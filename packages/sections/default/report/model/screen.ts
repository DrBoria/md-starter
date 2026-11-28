// ── WHAT A REPORT SCREEN IS GIVEN ───────────────────────────────────────────
//
// The folder screen and the group screen are the same request: one payload, the
// route's params, the report's vocabulary for status keys and for the pair
// board. They differ in layout, not in what the report hands them — so the
// contract is declared once and both screens are typed by it.
//
// A screen never paints a colour of its own: `statusOf` maps a finding's kind to
// a key of the nearest zone's `colors.status`, and the zone decides the ink.

import type { SnapshotDeps } from "@md-code/sections/default/report/model/pair/snapshot/board.js";
import type { ReportData, ReportDecision, ReportPair } from "@md-code/sections/default/report/model/types.js";
import type { PairTokenize } from "@md-code/sections/default/report/PairBrowser/board/tokens.js";
import type { PairMode } from "@md-code/sections/default/report/PairBrowser/modes.js";
import type { PairNote } from "@md-code/sections/default/report/PairBrowser/pane/legend.js";
import type { PairEngine } from "@md-code/sections/default/report/PairBrowser/view.js";
import type { ReactNode } from "react";

/** What a report screen needs: the payload, the route, and the report's own rules. */
export interface ReportScreenProps {
	data: ReportData;
	/** The route params: the folder (or group) that is open, and the chosen finding. */
	params: Readonly<Record<string, string | undefined>>;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** How this report counts the things inside a group ("util(s)"). */
	memberWord?: string;
	/** The diff modes this report draws, in reading order. */
	modes: readonly PairMode[];
	/** The engine of the report's own pair modes (AST / control flow / snapshots). */
	engine?: PairEngine;
	/** The matcher rules a snapshot board cannot own (CSS comparison, similarity). */
	snapshotDeps?: SnapshotDeps;
	/** The caption above the console block; the report's own words. */
	cliNote?: string;
	/** The mode a pair opens on, chosen by the report from the pair's evidence. */
	defaultMode?: (pair: ReportPair | undefined, decision: ReportDecision | null | undefined) => string;
	/** The report's own signature-evidence line for the legend. */
	signatureNote?: (pair: ReportPair | undefined) => PairNote | null;
	/** How the report writes a 0..1 score as a percent. */
	percentOf?: (value: number) => string;
	/** A report's own highlighter for the board. */
	tokenize?: PairTokenize;
}

/**
 * What the findings screen needs: the payload, the kinds it may offer, the
 * wording of its local column and the sentence beside the title. It is the same
 * shape the report already owns — a screen never invents vocabulary.
 */
export interface FindingsTableProps {
	data: ReportData;
	/** A finding kind or signal key → a key of the nearest zone's status map. */
	statusOf: (key: string) => string | undefined;
	/** The kinds the filter offers, in reading order. */
	kinds: readonly string[];
	/** How this report names the local side of a comparison ("Local util"). */
	localLabel?: string;
	/** The sentence beside the title: counts and a hint. */
	note?: ReactNode;
	/** True when the run also emits cluster rows (a representative, weakest link). */
	clusters?: boolean;
}
