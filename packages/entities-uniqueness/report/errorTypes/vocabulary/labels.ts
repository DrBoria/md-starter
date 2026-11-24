"use strict";

import { SIGNAL, KIND, TIER } from "../../../constants";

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

// What each KIND of finding IS, and the ESLint SEVERITY badge it wears. duplicate
// and extract are ERRORS (red); similar is a WARNING (yellow); alias is reuse,
// not a finding. Colours come from the report theme tokens (danger/warn).
const KINDS = {
	[KIND.Duplicate]: { label: "Error", color: "#ff6b6b", action: "use the shared type" },
	[KIND.Extract]: { label: "Error", color: "#ff6b6b", action: "extract a shared type" },
	[KIND.Similar]: { label: "Warning", color: "#fbbf24", action: "consider unifying" },
	[KIND.Cluster]: { label: "Error", color: "#ff6b6b", action: "extract one shared type" },
	[KIND.Inclusion]: { label: "Warning", color: "#fbbf24", action: "reuse the larger type" },
	[KIND.Alias]: { label: "Alias / inheritance", color: "#9aa7ff", action: "reuse the target — already shared" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
	unreadable: { label: "Not read", color: "#6b7788", action: "nothing — the file was skipped" },
};

const kindOf = (key) => KINDS[key] ?? KINDS[KIND.Similar];

// The same kinds as a COUNTABLE list (a tile says "Errors: 130"). The two error
// tiles carry the severity word; the extract tile keeps its own name so the
// reader knows WHY the error fired.
const KIND_TILES = Object.freeze([
	{ key: KIND.Duplicate, label: "Errors" },
	{ key: KIND.Extract, label: "Extraction candidates" },
	{ key: KIND.Similar, label: "Warnings" },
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

export {  SIGNALS, SIGNAL_KEYS, signalOf, signalColor, KINDS, kindOf, KIND_TILES, TIER_LABEL  };
