"use strict";

import { SIGNAL, KIND, TIER } from "../../../constants";

// The words the report uses for the four comparison groups. A signal is named
// once here and read back by the terminal report, the HTML page and the log, so
// "structure 1.00" in a message and the orange bar in the picture are the same
// thing. The colour is the ONE colour of that signal everywhere: legend, bar,
// highlighted row, evidence chip.

const SIGNALS = [
	{
		key: SIGNAL.Signature,
		label: "Signature",
		short: "sig",
		color: "#6ea8fe",
		what: "name, parameters and return type",
	},
	{
		key: SIGNAL.Structure,
		label: "Structure",
		short: "struct",
		color: "#f0a35e",
		what: "the set of constructs the body is built from",
	},
	{
		key: SIGNAL.Ast,
		label: "AST",
		short: "ast",
		color: "#b48ef0",
		what: "the exact expression tree of the body",
	},
	{
		key: SIGNAL.ControlFlow,
		label: "Control flow",
		short: "flow",
		color: "#56c8a8",
		what: "the order of branches, loops and returns",
	},
];

const SIGNAL_KEYS = SIGNALS.map((s) => s.key);

const signalOf = (key) => SIGNALS.find((s) => s.key === key) ?? SIGNALS[0];

const signalColor = (key) => signalOf(key).color;

// What each KIND of finding IS. The label keeps the KIND's own name (duplicate,
// similar, part, …) — it never becomes a severity word. KIND and SEVERITY are two
// axes: the KIND chip names what the finding is; a small SEVERITY badge sits
// beside it (see SEVERITY_BADGE). The colour is the KIND's own colour.
const KINDS = {
	[KIND.Duplicate]: { label: "Duplicate", color: "#6ea8fe", action: "use the canonical" },
	[KIND.Similar]: { label: "Similar", color: "#f0a35e", action: "consider the canonical" },
	[KIND.Part]: { label: "Partial duplicate", color: "#b48ef0", action: "reuse the canonical" },
	[KIND.Missing]: { label: "Missing util", color: "#56c8a8", action: "extract one shared util" },
	[KIND.Cluster]: { label: "Cross-file cluster", color: "#e879a0", action: "extract to utils" },
	[KIND.Trash]: { label: "Trash one-liner", color: "#9aa7ff", action: "inline at the call site" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
	unreadable: { label: "Not read", color: "#6b7788", action: "nothing — the file was skipped" },
};

// SEVERITY is the separate axis (how loud). It is a small badge next to the KIND
// word, never a replacement for it. Only the ESLint console prints the raw
// severity word; the page uses these short badges.
const SEVERITY_BADGE = Object.freeze({
	error: { label: "Error", color: "#ff6b6b" },
	warn: { label: "Warn", color: "#fbbf24" },
	off: { label: "", color: "#6b7788" },
});

const severityBadge = (severity) => SEVERITY_BADGE[severity] ?? SEVERITY_BADGE.off;

const kindOf = (key) => KINDS[key] ?? KINDS[KIND.Similar];

// The same kinds as a COUNTABLE list — every tile keeps the KIND's own name so
// the summary counts findings by WHAT they are, not by how loud they are.
const KIND_TILES = Object.freeze([
	{ key: KIND.Duplicate, label: "Duplicates" },
	{ key: KIND.Similar, label: "Similar" },
	{ key: KIND.Part, label: "Partial duplicates" },
	{ key: KIND.Missing, label: "Missing utils" },
	{ key: KIND.Cluster, label: "Cross-file copies" },
	{ key: KIND.Trash, label: "Trash one-liners" },
	{ key: KIND.Dropped, label: "Filtered out" },
]);

const TIER_LABEL = {
	[TIER.Error]: "Error (confidence ≥ error threshold)",
	[TIER.Warn]: "Warning (below error threshold)",
	none: "Below every threshold",
};

export {  SIGNALS, SIGNAL_KEYS, signalOf, signalColor, KINDS, kindOf, SEVERITY_BADGE, severityBadge, KIND_TILES, TIER_LABEL  };
