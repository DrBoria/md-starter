"use strict";

// The ONE vocabulary of the entities report. Every word the tool says — a
// signal name, a verdict, a repair verb, a diff-row kind — is written here once
// and read back by the terminal report, the HTML page and the log, so
// "properties 1.00" in a message and the blue bar in the picture are the same
// thing. The engine (matcher, decision-maker) keeps its own numeric knobs in
// `tuning.js`; this file is only the WORDS and the generic diff limits.

// ═══ 1. The five comparison signals ═════════════════════════════════════════
// Entities are compared as OBJECTS/TYPES, not functions: the shape (properties),
// the behaviour (methods), the call signatures INCLUDING the entity name (a name
// is part of a signature, not a verdict of its own), the VALUES the entity stands
// for (deep-compared trees), and the heritage (extends / implements / alias).
const SIGNAL = Object.freeze({
	Properties: "properties",
	Methods: "methods",
	Signature: "signature",
	Values: "values",
	Inheritance: "inheritance",
});

const SIGNAL_ORDER = Object.freeze([
	SIGNAL.Properties,
	SIGNAL.Methods,
	SIGNAL.Signature,
	SIGNAL.Values,
	SIGNAL.Inheritance,
]);

// ═══ 2. Severity tiers (two severities, three cuts) ═════════════════════════
// The TIER IS the ESLint severity word for the two severity-bearing cuts; the
// mid cut keeps its own name because it is a KIND of repair (extract a shared
// type), but its SEVERITY is ERROR — the owner's map:
//   error   → severity error (a near-duplicate),
//   extract → severity error (a strong extraction candidate),
//   warn    → severity warn  (weak similarity, informational).
const TIER = Object.freeze({
	Error: "error",
	Extract: "extract",
	Warn: "warn",
});

const TIER_ORDER = Object.freeze([TIER.Error, TIER.Extract, TIER.Warn]);

// The config dictionary: what each `thresholds` key means. Unknown or old keys
// are rejected against THIS table.
const THRESHOLD_KEY_MEANINGS = Object.freeze({
	[TIER.Error]: "minimum confidence for an ERROR finding — a near-duplicate entity (severity 2)",
	[TIER.Extract]: "minimum confidence for an EXTRACT finding — a strong shared-type candidate (severity 2)",
	[TIER.Warn]: "minimum confidence for a WARN finding — weak similarity worth reviewing (severity 1)",
});

// ═══ 3. Kinds of finding ════════════════════════════════════════════════════
const KIND = Object.freeze({
	Duplicate: "duplicate",
	Extract: "extract",
	Similar: "similar",
	Cluster: "cluster",
	Inclusion: "inclusion",
	Alias: "alias",
	Dropped: "dropped",
});

const KIND_LIST = Object.freeze([
	KIND.Duplicate,
	KIND.Extract,
	KIND.Similar,
	KIND.Cluster,
	KIND.Inclusion,
	KIND.Alias,
	KIND.Dropped,
]);

// ═══ 3b. Severity of each finding KIND ══════════════════════════════════════
// A KIND says WHAT the finding is; SEVERITY says HOW LOUD. duplicate and extract
// are ERROR (a copy / a strong extraction candidate); similar is WARN; an alias
// is reuse, not duplication, so it is OFF.
const KIND_SEVERITY = Object.freeze({
	[KIND.Duplicate]: TIER.Error,
	[KIND.Extract]: TIER.Error,
	[KIND.Similar]: TIER.Warn,
	[KIND.Cluster]: TIER.Error,
	[KIND.Inclusion]: TIER.Warn,
	[KIND.Alias]: "off",
	[KIND.Dropped]: "off",
});

/** The ESLint severity ("error" / "warn" / "off") of a finding kind. */
const severityOf = (kind) => KIND_SEVERITY[kind] ?? TIER.Warn;

// ═══ 3c. One pair, one verdict ══════════════════════════════════════════════
// Owner's rule: a PAIR gets exactly ONE verdict, and the per-kind totals
// therefore never count a pair twice. The ladder is extract > duplicate >
// similar: a pair that is an extraction fact is an EXTRACT (it says what to
// pull out; a bare "duplicate" does not say how to fix it), and only a pair
// with no extraction fact can stay a duplicate or a weakly-similar match.
const VERDICT_PRIORITY = Object.freeze([TIER.Extract, TIER.Error, TIER.Warn]);

/** Position of a tier in the verdict ladder (-1 when it is not a verdict). */
const verdictRank = (tier) => VERDICT_PRIORITY.indexOf(tier);

// ═══ 3d. Severity of a VERDICT tier ════════════════════════════════════════
// The one map both the ESLint rule and the CLI read, derived from
// KIND_SEVERITY so "extract is an error" is stated exactly once: an extract
// verdict is a TYPE ERROR in the CLI report too (it counts as an error, fails
// `--check` and is rendered as an error), so the tool never disagrees with
// itself about how loud a verdict is.
const TIER_SEVERITY = Object.freeze({
	[TIER.Error]: KIND_SEVERITY[KIND.Duplicate],
	[TIER.Extract]: KIND_SEVERITY[KIND.Extract],
	[TIER.Warn]: KIND_SEVERITY[KIND.Similar],
	alias: KIND_SEVERITY[KIND.Alias],
});

/** The ESLint severity ("error" / "warn" / "off") of a verdict tier. */
const severityOfTier = (tier) => TIER_SEVERITY[tier] ?? TIER.Warn;

// ═══ 4. Sentence codes — the only source of any verdict/message ═════════════
const CODE = Object.freeze({
	Duplicate: "duplicate",
	Extract: "extract",
	Similar: "similar",
	Cluster: "cluster",
	Inclusion: "inclusion",
	Alias: "alias",
	FilteredOut: "filteredOut",
	Confidence: "confidence",
	Headline: "headline",

	// Messages that are not about a finding: the run's own words.
	OptionValue: "optionValue",
	OptionInvalid: "optionInvalid",
	UnknownArgument: "unknownArgument",
	NoScanRoots: "noScanRoots",
	ConfigUnreadable: "configUnreadable",
	ParseFailed: "parseFailed",
	NoticeDetail: "noticeDetail",
	CatalogWriteFailed: "catalogWriteFailed",
	Crash: "crash",
});

// The one prefix every warning carries, so a line on stderr is attributable.
const WARN_PREFIX = "[entities-uniqueness] ";

// ═══ 5. Sides of a comparison ═══════════════════════════════════════════════
// Entities compares all pairs symmetrically; the two sides are just A and B.
const SIDE = Object.freeze({
	A: "a",
	B: "b",
});

// ═══ 6. Per-row annotation state (the diff gutter) ══════════════════════════
const MARK = Object.freeze({
	Same: "same",
	Differs: "differs",
});

// ═══ 7. Diff row types ══════════════════════════════════════════════════════
const ROW = Object.freeze({
	Equal: "equal",
	Change: "change",
	Add: "add",
	Remove: "remove",
	Fold: "fold",
});

// ═══ 8. Diff, code reading and overview limits ══════════════════════════════
const DIFF_CONTEXT = 3; // unchanged lines kept around a change before folding
const MAX_WORD_TOKENS = 400; // above this a changed line is not word-diffed

// How a source line is cut into comparable words (identifiers, runs of space, and
// single punctuation marks) — the word diff highlights inside a changed line.
// NOT frozen: a global regex carries `lastIndex`, so freezing it breaks `match`.
const WORD_TOKEN_RE = /[\w$]+|\s+|[^\w$\s]/g;

// ═══ 9. Actions a repair can carry ══════════════════════════════════════════
const ACTION = Object.freeze({
	UseShared: "use-shared",
	ExtractType: "extract-type",
	MergeEntities: "merge-entities",
	None: "none",
});

// ═══ 10. Tone of a "why" line ═══════════════════════════════════════════════
const TONE = Object.freeze({
	Agree: "agree",
	Disagree: "disagree",
	Veto: "veto",
	Off: "off",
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
	VERDICT_PRIORITY,
	verdictRank,
	TIER_SEVERITY,
	severityOfTier,
	CODE,
	WARN_PREFIX,
	SIDE,
	MARK,
	ROW,
	DIFF_CONTEXT,
	MAX_WORD_TOKENS,
	WORD_TOKEN_RE,
	ACTION,
	TONE,
};
