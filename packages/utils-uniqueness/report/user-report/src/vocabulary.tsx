// This report's own vocabulary, in one place: which counters the summary strip
// shows, which status key paints a kind, how a pair's modes are named and what
// the two explanatory paragraphs say.
//
// The sections draw the screens; every word and every tone below belongs to the
// report. A tone is a KEY of the report zone's status map (README §3.4), never a
// colour — the payload still carries the hex the terminal report prints, and the
// page does not read it.

import { Stat } from "@md-code/components/stat";
import { Tone } from "@md-code/sections/report";
import type { PairMode, ReportData, ReportMeta } from "@md-code/sections/report";
import { fixed } from "@md-code/utils/format";
import { SIGNALS } from "@md-code/utils-uniqueness/report/errorTypes/vocabulary/labels.js";
import React from "react";

/** The status key of a vocabulary word the report zone does not name itself. */
const STATUS_OF: Readonly<Record<string, string>> = {
	// Kinds whose own key is not in the zone's status map.
	missing: "teal",
	cluster: "rose",
	dropped: "grey",
	unreadable: "grey",
	// The kind names the reports share: the zone names the MEANING, the report
	// keeps its own word for the kind.
	duplicate: "danger",
	similar: "warn",
	part: "violet",
	trash: "indigo",
	// Severities.
	error: "danger",
	warn: "warn",
	off: "grey",
	// The comparison groups.
	signature: "accent",
	structure: "amber",
	ast: "violet",
	controlFlow: "teal",
	accent: "accent",
};

/** A finding kind, a severity or a signal key → a key of the report's status map. */
export const statusOf = (key: string): string | undefined => STATUS_OF[key] ?? key;

/** The pair screen's modes: one per comparison group the run scored. */
export const MODES: readonly PairMode[] = SIGNALS.map((signal) => ({
	key: signal.key,
	label: signal.label,
	what: signal.what,
	status: statusOf(signal.key),
}));

/** The counters across the top of the summary, in this report's own order. */
export const statsOf = (data: ReportData): React.ReactNode => (
	<>
		<Stat label="Findings" value={data.stats.findings} />
		<Stat label="Errors" value={data.stats.errors ?? 0} $status="danger" />
		<Stat label="Warnings" value={data.stats.warnings ?? 0} $status="warn" />
		<Stat label="Diffs" value={data.stats.pairs} $status="accent" />
		<Stat label="Groups" value={data.stats.groups} $status="violet" />
		<Stat label="Folders" value={data.stats.folders} $status="teal" />
	</>
);

/** What was compared, and against what: the paragraph under the kind tiles. */
export const comparedNote = (meta: ReportMeta): React.ReactNode => (
	<>
		Compared {meta.appCount} app util(s) against {meta.canonCount} canonical util(s) in {meta.filesScanned} file(s).
		{meta.catalogPath ? ` Catalog: ${meta.catalogPath}.` : " No catalog — only live pairs were compared."}
	</>
);

/** How a pair crosses the two confidence thresholds, and what can veto it. */
export const verdictNote = (data: ReportData): React.ReactNode => (
	<>
		A pair becomes a <Tone $status="danger">duplicate</Tone> at {fixed(data.decisions?.thresholds?.duplicate ?? Number.NaN)} and a{" "}
		<Tone $status="warn">similar</Tone> at {fixed(data.decisions?.thresholds?.similar ?? Number.NaN)} — unless a gate vetoes it
		(small body, mismatched return kind, different AST). Every gate that fired is named under the diff.
	</>
);

/** The legend under the page: the two comparison tones, then one line per signal. */
export const legendOf = (data: ReportData): readonly { key: string; label: React.ReactNode; status?: string; title?: string }[] => [
	{ key: "same", label: "this group sees the two rows as the same", status: "same" },
	{ key: "differs", label: "this group sees them as different", status: "differs" },
	...(data.signals ?? []).map((signal) => ({
		key: signal.key,
		label: signal.label,
		status: statusOf(signal.key),
		title: signal.what ?? undefined,
	})),
];
