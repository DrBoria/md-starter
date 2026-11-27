"use strict";

import { SIGNAL, KIND, KIND_LIST, TIER, severityOf } from "@md-code/component-uniqueness/constants.js";

// The words the report uses for the five comparison groups. A signal is named
// once here and read back by the terminal report, the HTML page and the log, so
// "structure 0.80" in a message and the blue bar in the picture are the same
// thing. The colour is the ONE colour of that signal everywhere.

const SIGNALS = [
	{
		key: SIGNAL.Structure,
		label: "Structure",
		short: "struct",
		color: "#6ea8fe",
		what: "the DOM tree and its styling (tags, CSS, text)",
	},
	{
		key: SIGNAL.Styles,
		label: "Styles",
		short: "styles",
		color: "#e879a0",
		what: "the CSS that matters per element: typography for text, layout for containers, offsets when positioned, colors and surfaces",
	},
	{
		key: SIGNAL.Behavior,
		label: "Behavior",
		short: "behav",
		color: "#f0a35e",
		what: "the events the component handles (onClick, onChange…)",
	},
	{
		key: SIGNAL.A11y,
		label: "Accessibility",
		short: "a11y",
		color: "#56c8a8",
		what: "the ARIA roles / attributes and test ids",
	},
	{
		key: SIGNAL.Framework,
		label: "Framework",
		short: "fw",
		color: "#b48ef0",
		what: "the props it takes and the child components it renders",
	},
	{
		key: SIGNAL.Name,
		label: "Name",
		short: "name",
		color: "#ffd166",
		what: "the component name and its file basename",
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
	[KIND.Missing]: { label: "Missing component", color: "#56c8a8", action: "extract a shared component" },
	[KIND.RawHtml]: { label: "Raw HTML", color: "#e879a0", action: "replace with the canonical component" },
	[KIND.Part]: { label: "Copied part", color: "#b48ef0", action: "reuse the canonical component" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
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
	{ key: KIND.Missing, label: "Missing components" },
	{ key: KIND.RawHtml, label: "Raw HTML" },
	{ key: KIND.Part, label: "Copied parts" },
	{ key: KIND.Dropped, label: "Filtered out" },
]);

const TIER_LABEL = {
	[TIER.Error]: "Error (confidence ≥ error threshold)",
	[TIER.Warn]: "Warning (warn ≤ confidence < error)",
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
