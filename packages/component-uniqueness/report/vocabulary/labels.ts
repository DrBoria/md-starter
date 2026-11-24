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

// What each KIND of finding IS, and the ESLint SEVERITY badge it wears. A copied
// component (duplicate / copied part) is an ERROR (red); similar / missing / raw
// HTML are WARNINGS (yellow). Colours are the report theme tokens (danger/warn).
const KINDS = {
	[KIND.Duplicate]: { label: "Error", color: "#ff6b6b", action: "use the canonical component" },
	[KIND.Similar]: { label: "Warning", color: "#fbbf24", action: "consider unifying" },
	[KIND.Missing]: { label: "Warning", color: "#fbbf24", action: "extract a shared component" },
	[KIND.RawHtml]: { label: "Warning", color: "#fbbf24", action: "replace with the canonical component" },
	[KIND.Part]: { label: "Error", color: "#ff6b6b", action: "reuse the canonical component" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
};

const kindOf = (key) => KINDS[key] ?? KINDS[KIND.Similar];

// The same kinds as a COUNTABLE list (a tile says "Errors: 12"). The two error
// tiles carry the severity word; the rest stay descriptive.
const KIND_TILES = Object.freeze([
	{ key: KIND.Duplicate, label: "Errors" },
	{ key: KIND.Similar, label: "Warnings" },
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

export {  SIGNALS, SIGNAL_KEYS, signalOf, signalColor, KINDS, kindOf, KIND_TILES, TIER_LABEL  };