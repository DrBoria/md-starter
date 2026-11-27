"use strict";

import { SIGNAL, KIND, KIND_LIST, TIER, severityOf } from "@md-code/entities-uniqueness/constants.js";

// The words the report uses for the five comparison groups. A signal is named
// once here and read back by the terminal report, the HTML page and the log, so
// "properties 1.00" in a message and the blue bar in the picture are the same
// thing. The colour is the ONE colour of that signal everywhere: legend, bar,
// highlighted row, evidence chip.
//
// There is no separate "Name" group: a name is part of a SIGNATURE, so the entity
// name is compared and shown inside the Signature group.

const SIGNALS = [
	{
		key: SIGNAL.Properties,
		label: "Properties",
		short: "props",
		color: "#6ea8fe",
		what: "the set of property names and their types",
	},
	{
		key: SIGNAL.Methods,
		label: "Methods",
		short: "methods",
		color: "#f0a35e",
		what: "the set of method names",
	},
	{
		key: SIGNAL.Signature,
		label: "Signature",
		short: "sig",
		color: "#b48ef0",
		what: "the entity name and the method parameters / return types",
	},
	{
		key: SIGNAL.Values,
		label: "Values",
		short: "vals",
		color: "#56c8a8",
		what: "the values the entity stands for, deep-compared (a renamed copy)",
	},
	{
		key: SIGNAL.Inheritance,
		label: "Inheritance",
		short: "inh",
		color: "#ffd166",
		what: "the shared extends / implements bases, and aliases",
	},
];

const SIGNAL_KEYS = SIGNALS.map((s) => s.key);

const signalOf = (key) => SIGNALS.find((s) => s.key === key) ?? SIGNALS[0];

const signalColor = (key) => signalOf(key).color;

// What each KIND of finding IS. KIND and SEVERITY are two axes: the KIND chip
// names what the finding is; a small SEVERITY badge sits beside it (see
// SEVERITY_BADGE). Two kinds are the exception: `duplicate` and `similar` ARE
// their severity words (X-K: duplicate→error, similar→warn), so they carry no
// KIND chip — the severity badge already says it. They stay in the domain
// (`KIND`, `KIND_LIST`, `KIND_SEVERITY`) so counting keeps working; only this
// chip vocabulary omits them.
const KINDS = {
	[KIND.Extract]: { label: "Extract", color: "#56c8a8", action: "extract a shared type" },
	[KIND.Cluster]: { label: "Cross-file cluster", color: "#e879a0", action: "extract one shared type" },
	[KIND.Inclusion]: { label: "Inclusion", color: "#b48ef0", action: "reuse the larger type" },
	[KIND.Alias]: { label: "Alias / inheritance", color: "#9aa7ff", action: "reuse the target — already shared" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
	unreadable: { label: "Not read", color: "#6b7788", action: "nothing — the file was skipped" },
};

// The finding kinds that still get a KIND chip, in the domain's order. Used by
// the kind filter and any place that enumerates chips; `duplicate` / `similar`
// are intentionally absent (they are only ever the severity badge).
const KIND_CHIPS = Object.freeze(KIND_LIST.filter((k) => k !== KIND.Duplicate && k !== KIND.Similar));

// SEVERITY is the separate axis (how loud). It is a small badge next to the KIND
// word, never a replacement for it. Only the ESLint console prints the raw
// severity word; the page uses these short badges.
const SEVERITY_BADGE = Object.freeze({
	error: { label: "Error", color: "#ff6b6b" },
	warn: { label: "Warn", color: "#fbbf24" },
	off: { label: "", color: "#6b7788" },
});

const severityBadge = (severity) => SEVERITY_BADGE[severity] ?? SEVERITY_BADGE.off;

const kindOf = (key) => KINDS[key] ?? { label: "", color: "", action: "" };

// The colour a kind chip is painted with. Chip-less kinds (duplicate/similar)
// fall back to their severity colour so the kind filter still reads as the
// Error/Warn it maps to.
const chipColorOf = (key) => kindOf(key).color || severityBadge(severityOf(key)).color;

// The chip kinds as a COUNTABLE list for the summary tiles. `duplicate` and
// `similar` are counted by the Errors / Warnings stats at the top instead, so
// they are not tiles here.
const KIND_TILES = Object.freeze([
	{ key: KIND.Extract, label: "Extraction candidates" },
	{ key: KIND.Cluster, label: "Cross-file copies" },
	{ key: KIND.Inclusion, label: "Contained shapes" },
	{ key: KIND.Alias, label: "Aliases / inheritance" },
	{ key: KIND.Dropped, label: "Filtered out" },
]);

const TIER_LABEL = {
	[TIER.Error]: "Error (confidence ≥ error threshold)",
	[TIER.Extract]: "Extraction candidate — Error (extract ≤ confidence < error)",
	[TIER.Warn]: "Warning (warn ≤ confidence < extract)",
	none: "Below every threshold",
};

export {
	SIGNALS,
	SIGNAL_KEYS,
	signalOf,
	signalColor,
	KINDS,
	kindOf,
	chipColorOf,
	KIND_CHIPS,
	SEVERITY_BADGE,
	severityBadge,
	KIND_TILES,
	TIER_LABEL,
};
