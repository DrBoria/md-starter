// This report's own vocabulary, in one place: which counters the summary strip
// shows, which status key paints a kind, how a pair's modes are named and what
// the explanatory paragraphs say.
//
// The sections draw the screens; every word and every tone below belongs to the
// report. A tone is a KEY of the report zone's status map (README §3.4), never a
// colour — the payload still carries the hex the terminal report prints, and the
// page does not read it.

import { Stat } from "@md-code/components/stat";
import { SIGNALS } from "@md-code/entities-uniqueness/report/errorTypes/vocabulary/labels.js";
import { Tone } from "@md-code/sections/report";
import type { PairMode, ReportData, ReportMeta } from "@md-code/sections/report";
import { fixed } from "@md-code/utils/format";
import React from "react";

/** The status key of a vocabulary word the report zone does not name itself. */
const STATUS_OF: Readonly<Record<string, string>> = {
	// The comparison groups.
	properties: "accent",
	methods: "amber",
	signature: "violet",
	values: "teal",
	inheritance: "gold",
	// Kinds whose own key is not in the zone's status map.
	extract: "teal",
	cluster: "rose",
	inclusion: "violet",
	alias: "indigo",
	dropped: "grey",
	unreadable: "grey",
	// The kind names the reports share: the zone names the MEANING, the report
	// keeps its own word for the kind.
	duplicate: "danger",
	similar: "warn",
	// Severities.
	error: "danger",
	warn: "warn",
	off: "grey",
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

/** "1 entity" / "3 entities" — the count the report is about. */
const entities = (count: number): string => `${count} ${count === 1 ? "entity" : "entities"}`;

/** The counters across the top of the summary, in this report's own order. */
export const statsOf = (data: ReportData): React.ReactNode => (
	<>
		<Stat label="Findings" value={data.stats.findings} />
		<Stat label="Errors" value={(data.stats.duplicates ?? 0) + (data.stats.extract ?? 0)} $status="danger" />
		<Stat label="Extract" value={data.stats.extract ?? 0} $status="danger" />
		<Stat label="Warnings" value={data.stats.similar ?? 0} $status="warn" />
		<Stat label="Diffs" value={data.stats.pairs} $status="violet" />
		<Stat label="Groups" value={data.stats.groups} $status="teal" />
	</>
);

/** What was compared, and against what: the paragraph under the kind tiles. */
export const comparedNote = (meta: ReportMeta): React.ReactNode => (
	<>
		Compared {entities(meta.entityCount ?? 0)} across {meta.filesScanned} file(s).
		{meta.catalogPath ? ` Catalog: ${meta.catalogPath}.` : " No catalog — only live pairs were compared."}
	</>
);

/** How a pair crosses the three confidence thresholds, and what happens without evidence. */
export const verdictNote = (data: ReportData): React.ReactNode => {
	const thresholds = data.decisions?.thresholds;
	const at = (key: string): string => fixed(thresholds?.[key] ?? Number.NaN);

	return (
		<>
			A pair becomes a <Tone $status="danger">duplicate</Tone> at {at("duplicate")}, an <Tone $status="warn">extraction candidate</Tone> at{" "}
			{at("extract")} and <Tone $status="accent">similar</Tone> at {at("similar")}. A signal with no evidence for the pair has its
			weight redistributed; every signal&apos;s share is named under the diff.
		</>
	);
};

/** The legend under the page: the two comparison tones, then one line per signal. */
export const legendOf = (
	data: ReportData,
): readonly { key: string; label: React.ReactNode; status?: string; title?: string }[] => [
	{ key: "same", label: "this group sees the two rows as the same", status: "same" },
	{ key: "differs", label: "this group sees them as different", status: "differs" },
	...(data.signals ?? []).map((signal) => ({
		key: signal.key,
		label: signal.label,
		status: statusOf(signal.key),
		title: signal.what ?? undefined,
	})),
];
