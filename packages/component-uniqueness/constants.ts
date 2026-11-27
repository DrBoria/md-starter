"use strict";

// The ONE vocabulary of the component report. Every word the tool says — a
// signal name, a verdict, a repair verb — is written here once and read back by
// the terminal report, the HTML page and the log, so "structure 0.80" in a
// message and the blue bar in the picture are the same thing. The engine
// (matcher, decision-maker) keeps its own numeric knobs; this file is only WORDS.

// ═══ 1. The five comparison signals ═════════════════════════════════════════
// Components are compared by their DOM structure + CSS, their behaviour (events),
// their accessibility profile, their framework profile (props / child components)
// and their name. Unlike entities, `name` IS a signal here: the engine weights it.
const SIGNAL = Object.freeze({
	Structure: "structure",
	Styles: "styles",
	Behavior: "behavior",
	A11y: "a11y",
	Framework: "framework",
	Name: "name",
});

const SIGNAL_ORDER = Object.freeze([
	SIGNAL.Structure,
	SIGNAL.Styles,
	SIGNAL.Behavior,
	SIGNAL.A11y,
	SIGNAL.Framework,
	SIGNAL.Name,
]);

// ═══ 2. Severity tiers ══════════════════════════════════════════════════════
// The TIER IS the ESLint severity word: thresholds.error / thresholds.warn, the
// ESLint rule maps error → severity 2 and warn → severity 1, badges say
// Error (red) / Warning (yellow).
const TIER = Object.freeze({
	Error: "error",
	Warn: "warn",
});

const TIER_ORDER = Object.freeze([TIER.Error, TIER.Warn]);

// The config dictionary: what each `thresholds` key means. Unknown/old keys are
// rejected against THIS table.
const THRESHOLD_KEY_MEANINGS = Object.freeze({
	[TIER.Error]: "minimum confidence for an ERROR finding — a copied component (severity 2)",
	[TIER.Warn]: "minimum confidence for a WARN finding — a similar component worth reviewing (severity 1)",
});

// ═══ 3. Kinds of finding ════════════════════════════════════════════════════
const KIND = Object.freeze({
	Duplicate: "duplicate",
	Similar: "similar",
	Missing: "missing",
	RawHtml: "rawhtml",
	Part: "part",
	Dropped: "dropped",
});

const KIND_LIST = Object.freeze([KIND.Duplicate, KIND.Similar, KIND.Missing, KIND.RawHtml, KIND.Part, KIND.Dropped]);

// ═══ 3b. Severity of each finding KIND ══════════════════════════════════════
// A KIND says WHAT the finding is; SEVERITY says HOW LOUD. A copied component
// (duplicate / part) is an ERROR; a recommendation (similar / missing / raw
// HTML) is a WARNING.
const KIND_SEVERITY = Object.freeze({
	[KIND.Duplicate]: TIER.Error,
	[KIND.Similar]: TIER.Warn,
	[KIND.Missing]: TIER.Warn,
	[KIND.RawHtml]: TIER.Warn,
	[KIND.Part]: TIER.Error,
	[KIND.Dropped]: "off",
});

/** The ESLint severity ("error" / "warn" / "off") of a finding kind. */
const severityOf = (kind) => KIND_SEVERITY[kind] ?? TIER.Warn;

// ═══ 4. Sentence codes — the only source of any verdict/message ═════════════
const CODE = Object.freeze({
	Duplicate: "duplicate",
	Similar: "similar",
	Missing: "missing",
	RawHtml: "rawHtml",
	Part: "part",
	FilteredOut: "filteredOut",
	Confidence: "confidence",
	Headline: "headline",
});

const WARN_PREFIX = "[component-uniqueness] ";

// ═══ 5. Sides of a comparison ═══════════════════════════════════════════════
// Components compare an app (local) component against a canonical one.
const SIDE = Object.freeze({
	App: "app",
	Canon: "canon",
});

// ═══ 6. Per-row annotation state (the diff gutter) ══════════════════════════
const MARK = Object.freeze({
	Same: "same",
	Differs: "differs",
});

// ═══ 7. Actions a repair can carry ══════════════════════════════════════════
const ACTION = Object.freeze({
	UseCanonical: "use-canonical",
	ExtractComponent: "extract-component",
	ReplaceRawHtml: "replace-raw-html",
	None: "none",
});

// ═══ 8. Tone of a "why" line ════════════════════════════════════════════════
const TONE = Object.freeze({
	Agree: "agree",
	Disagree: "disagree",
	Veto: "veto",
	Off: "off",
});

// ═══ 9. Gates that stop a verdict ═══════════════════════════════════════════
// A gate is a reason a high score stops short of a tier. The names travel to the
// report, so they are frozen values, not free strings.
const VETO = Object.freeze({
	// The pair matched, but with too FEW DOM pieces: one or two repeating
	// matched elements can never make a duplicate (or even a similar finding).
	ThinEvidence: "thinEvidence",
	// A component of two real DOM elements is too small a thing to call a copy
	// of another component, whatever the score says.
	SmallDom: "smallDom",
});

// The DUPLICATE tier may not be reached with a thin-evidence pair or a tiny DOM;
// the SIMILAR tier only requires real evidence mass. SmallDom therefore guards
// COMPONENT copies only: partial candidates (a raw element suggestion, a part)
// are not whole components and may still surface as a similarity recommendation.
const DUPLICATE_GATES = Object.freeze([VETO.SmallDom, VETO.ThinEvidence]);
const SIMILAR_GATES = Object.freeze([VETO.ThinEvidence]);

// ═══ 10. Gate limits ════════════════════════════════════════════════════════
const GATE_LIMITS = Object.freeze({
	// Evidence MASS a pair must accumulate before any verdict at all: three
	// independent matched DOM pieces. (One or two are never enough.)
	MIN_EVIDENCE_PIECES: 3,
	// A component needs at least this many REAL DOM nodes (≤2 is too small):
	// wrappers and text nodes do not count.
	MIN_SIGNIFICANT_DOM_NODES: 3,
	// How much of a matched DOM piece a REPEAT of the same form keeps: the k-th
	// identical adjacent node is worth `RUN_DECAY^k` of the first, so a pile of
	// five identical nodes is one habit, not five pieces.
	RUN_DECAY: 0.5,
});

export {
	SIGNAL,
	SIGNAL_ORDER,
	TIER,
	TIER_ORDER,
	THRESHOLD_KEY_MEANINGS,
	KIND,
	KIND_LIST,
	KIND_SEVERITY,
	severityOf,
	CODE,
	WARN_PREFIX,
	SIDE,
	MARK,
	ACTION,
	TONE,
	VETO,
	DUPLICATE_GATES,
	SIMILAR_GATES,
	GATE_LIMITS,
};
