"use strict";

import { SIGNAL, KIND, TIER } from "../../constants";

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

// What each KIND of finding IS. The label keeps the KIND's own name (duplicate,
// similar, missing, …) — it never becomes a severity word. KIND and SEVERITY are
// two axes: the KIND chip names what the finding is; a small SEVERITY badge sits
// beside it (see SEVERITY_BADGE). The colour is the KIND's own colour.
const KINDS = {
	[KIND.Duplicate]: { label: "Duplicate", color: "#6ea8fe", action: "use the canonical component" },
	[KIND.Similar]: { label: "Similar", color: "#f0a35e", action: "consider unifying" },
	[KIND.Missing]: { label: "Missing component", color: "#56c8a8", action: "extract a shared component" },
	[KIND.RawHtml]: { label: "Raw HTML", color: "#e879a0", action: "replace with the canonical component" },
	[KIND.Part]: { label: "Copied part", color: "#b48ef0", action: "reuse the canonical component" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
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

export {  SIGNALS, SIGNAL_KEYS, signalOf, signalColor, KINDS, kindOf, SEVERITY_BADGE, severityBadge, KIND_TILES, TIER_LABEL  };