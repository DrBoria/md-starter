"use strict";

// One explanation per pair, in the SAME shape the utils report uses, so the
// DecisionPanel, the signal pills and the CLI verdict rows read it unchanged.
//
// `decision` is what the entities `decide()` returned: it already carries
// `contributions` (the share of the verdict each signal produced) and
// `evidencing` (which identity signals had discriminating evidence). This module
// only turns those numbers into the reader's words — it never re-decides.
//
// It lives in the report (not the engine) so the entities decision-maker stays
// free of any report dependency; the UI only cares about the output shape.

import { SIGNALS } from "./vocabulary/labels";
import { PHRASES, fill } from "./vocabulary/phrases";
import { num, pct, showValue } from "./vocabulary/format";
import { labelOfEvidence } from "./vocabulary/evidence";
import { KIND, TIER, TONE } from "@md-code/entities-uniqueness/constants.js";

const chips = (evidence) =>
	Object.entries(evidence ?? {})
		.filter(([, value]) => value !== undefined && value !== null)
		.map(([key, value]) => ({ key, label: labelOfEvidence(key), value: showValue(value) }));

// `decision.contributions` is the engine's own share-of-verdict per signal; when
// it is absent (a replayed log) fall back to weight × score over the total.
const contributionOf = (decision, key, totalWeight) => {
	if (decision.contributions && Number.isFinite(decision.contributions[key])) return decision.contributions[key];
	const score = decision.signals?.[key]?.score ?? 0;
	const weight = decision.weights?.[key] ?? 0;

	return (weight * score) / (totalWeight || 1);
};

// The engine's fast-path verdicts carry a `reason` naming the structural fact
// that decided the pair ("renamed copy: …", "same value set: …"). Map it to the
// reader's sentence; null when the verdict came from the weighted blend.
const fastPhrase = (decision) => {
	const reason = String(decision.reason ?? "");
	if (reason.startsWith("renamed copy")) return PHRASES.fastRenamedCopy;
	if (reason.startsWith("same value set")) return PHRASES.fastValueSet;
	if (reason.startsWith("alias:") || reason.startsWith("store-model copy:") || reason.startsWith("identical shape:"))
		return reason;
	if (reason.startsWith("values-only pair")) return PHRASES.valuesOnly;

	return null;
};

// `members` is the EFFECTIVE compared-member set for the pair (per group), or
// null when the caller has no entity context. It is passed through untouched so
// the page can read exactly what the decision compared — it never re-derives it.
const explain = (decision, members = null) => {
	const totalWeight = SIGNALS.reduce((sum, s) => sum + (decision.weights?.[s.key] ?? 0), 0) || 1;
	const evidencing = new Set(decision.evidencing ?? SIGNALS.map((s) => s.key));

	// The engine keeps `name` as an always-on bonus that is part of the SIGNATURE
	// verdict (a name is part of a signature). The report has no Name group, so the
	// name's weight and share of the verdict are folded into the Signature row.
	const nameWeight = decision.weights?.name ?? 0;
	const nameContribution = contributionOf(decision, "name", totalWeight);

	// A fast-path verdict (renamed copy, same value set, alias, …) is decided by
	// ONE structural fact, not by the weighted blend — the weights printed next
	// to it would claim a share the signal never had. Say the fact instead.
	const fast = fastPhrase(decision);
	const fastKeys = fast === null ? [] : (decision.evidencing ?? []);

	const rows = SIGNALS.map((signal) => {
		const sig = decision.signals?.[signal.key] ?? {};
		const score = sig.score ?? 0;
		const isSignature = signal.key === "signature";
		const weight = (decision.weights?.[signal.key] ?? 0) + (isSignature ? nameWeight : 0);
		// A signal with no evidence for the pair is OFF: its weight was redistributed,
		// so it neither supports nor refutes the verdict. `signature` is always on —
		// it carries the entity name, which always exists.
		const applied = sig.hasEvidence !== false && (isSignature || evidencing.has(signal.key));
		const contribution = contributionOf(decision, signal.key, totalWeight) + (isSignature ? nameContribution : 0);

		return {
			key: signal.key,
			label: signal.label,
			short: signal.short,
			color: signal.color,
			what: signal.what,
			score,
			weight,
			contribution,
			applied,
			// The verdict came from this signal's structural fact, not the blend.
			fastPath: fastKeys.includes(signal.key),
			evidence: chips(sig.evidence),
		};
	});

	const why = [];
	if (fast !== null) why.push({ tone: TONE.Agree, signal: (decision.evidencing ?? [])[0] ?? "values", text: fast });
	for (const row of [...rows].sort((a, b) => b.contribution - a.contribution)) {
		if (!row.applied) {
			why.push({ tone: TONE.Off, signal: row.key, text: fill(PHRASES.signalOff, { label: row.label }) });
			continue;
		}
		if (fast !== null && (decision.evidencing ?? []).includes(row.key)) continue;
		const template = row.score >= 0.6 ? PHRASES.signal : PHRASES.signalDisagrees;
		why.push({
			tone: row.score >= 0.6 ? TONE.Agree : TONE.Disagree,
			signal: row.key,
			text: fill(template, { label: row.label, score: num(row.score), weight: pct(row.weight), what: row.what }),
		});
	}

	const verdict =
		decision.tier === TIER.Error
			? KIND.Duplicate
			: decision.tier === TIER.Extract
				? KIND.Extract
				: decision.tier === TIER.Warn
					? KIND.Similar
					: "none";

	return {
		confidence: decision.confidence ?? 0,
		tier: decision.tier,
		verdict,
		thresholds: decision.thresholds ?? {},
		weights: decision.weights ?? {},
		vetoes: [],
		reason: decision.reason ?? null,
		// The effective compared members per group — the report models and links
		// are built from this same set, so the UI shows exactly what was compared.
		members,
		signals: rows,
		why,
		headline: (() => {
			const top = [...rows].sort((a, b) => b.contribution - a.contribution)[0];
			return fill(PHRASES.headline, {
				confidence: num(decision.confidence),
				top: top ? top.label : "—",
				share: pct(top ? top.contribution : 0),
			});
		})(),
	};
};

export { explain };
