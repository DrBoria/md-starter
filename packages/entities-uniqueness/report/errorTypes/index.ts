"use strict";

// The vocabulary of the report, in one place:
//
//   describeComp(comp) -> findings[]
//
// Every finding is the same SHAPE, whatever produced it, and every sentence comes
// from a CODE (`./codes`):
//
//   { id, code, params, kind, label, color,      what it says and how it looks
//     left, right,                                the two places (or one)
//     confidence, tier,                           the numbers
//     message,                                    render(code, params)
//     fix,                                        the repair, structured
//     decision,                                   per-signal scores + why lines
//     evidence, dropped, members }                the raw facts behind it
//
// This is the single producer: the markdown report, the HTML page and (through
// `render`) the ESLint message all consume the same objects. No renderer parses
// a sentence, and no producer writes one.
//
// Entities compares all pairs SYMMETRICALLY ({a, b}), unlike utils' app/canonical
// asymmetry. The two sides are just A and B; there is no "canonical folder".

import { kindOf, severityBadge } from "./vocabulary/labels";
import { render, kindOfCode } from "./codes";
import { explain } from "./explain";
import { effectiveMembers } from "@md-code/entities-uniqueness/report/matchers/effective.js";
import { CODE, KIND, SIDE, TIER, severityOf } from "@md-code/entities-uniqueness/constants.js";
import * as asks from "@md-code/entities-uniqueness/report/asks.js";

// An entity place: the report only needs where it is and what it is called.
const place = (entity) => ({
	name: entity?.name ?? null,
	path: entity?.sourceFile ?? entity?.path ?? null,
	line: entity?.line ?? null,
	endLine: entity?.endLine ?? entity?.line ?? null,
	kind: entity?.kind ?? null,
});

const conf = (value) => (Number.isFinite(value) ? value.toFixed(2) : "n/a");
const pct = (value) => (Number.isFinite(value) ? `${Math.round(value * 100)}%` : "n/a");

const finding = ({
	id,
	code,
	params,
	left,
	right = null,
	fix,
	decision = null,
	evidence = {},
	dropped = null,
	members = null,
	suffix = "",
}) => {
	const kind = kindOfCode(code) ?? KIND.Similar;
	const meta = kindOf(kind);
	// KIND names WHAT the finding is; SEVERITY (a separate axis) is the small
	// badge beside it.
	const severity = severityOf(kind);
	const badge = severityBadge(severity);

	return {
		id,
		code,
		params,
		kind,
		label: meta.label,
		color: meta.color,
		severity,
		severityLabel: badge.label,
		severityColor: badge.color,
		left,
		right,
		confidence: decision ? decision.confidence : null,
		tier: decision ? decision.tier : null,
		message: `${render(code, params)}${suffix}`,
		fix,
		decision,
		evidence,
		dropped,
		members,
	};
};

// The code for a tier: duplicate / extract / similar / alias each have their own
// verdict. An alias is reuse, not duplication, so it never maps to Duplicate.
const codeOfTier = (tier) =>
	tier === TIER.Error
		? CODE.Duplicate
		: tier === TIER.Extract
			? CODE.Extract
			: tier === "alias"
				? CODE.Alias
				: CODE.Similar;

const pairFinding = (match, opts = {}) => {
	// The effective compared-member set is the SAME list the report models use: the
	// decision-maker already scored without the ignored members, and the payload
	// states them so no screen can invent a comparison.
	const decision = explain(match.decision, effectiveMembers(match.a, match.b, opts));
	const code = codeOfTier(match.tier ?? match.decision.tier);
	const left = place(match.a);
	const right = place(match.b);
	const fix =
		code === CODE.Duplicate
			? asks.useShared(left, right)
			: code === CODE.Extract
				? asks.extractType(left, right, match.decision.shared ?? [])
				: code === CODE.Alias
					? asks.none()
					: asks.none();

	return finding({
		id: `${code}:${left.path}#${left.name}=>${right.path}#${right.name}`,
		code,
		params: {
			left: `\`${left.name}\``,
			right: `\`${right.name}\``,
			confidence: `${conf(decision.confidence)} (${pct(decision.confidence)})`,
		},
		left: { ...left, side: SIDE.A },
		right: { ...right, side: SIDE.B },
		fix,
		decision,
		evidence: { reason: match.reason },
	});
};

const droppedFinding = (dropped, opts = {}) => {
	const match = dropped.match ?? dropped;
	const decision = explain(match.decision, effectiveMembers(match.a, match.b, opts));
	const left = place(match.a);
	const right = place(match.b);
	const why = dropped.reason ?? "";

	return finding({
		id: `dropped:${left.path}#${left.name}=>${right.path}#${right.name}`,
		code: CODE.FilteredOut,
		params: { left: `\`${left.name}\``, right: `\`${right.name}\``, reason: why },
		left: { ...left, side: SIDE.A },
		right: { ...right, side: SIDE.B },
		fix: asks.none(),
		decision,
		evidence: { filter: dropped.filter, reason: why },
		suffix: ` Filtered out by \`${dropped.filter ?? "filter"}\`: ${why}`,
		dropped: { filter: dropped.filter, reason: why },
	});
};

const clusterFinding = (cluster, index) => {
	const members = cluster.members ?? [];
	const weakest = (cluster.pairs ?? []).reduce((min, p) => Math.min(min, p.decision?.confidence ?? 1), 1);
	const names = members.map((m) => m.name).join(", ");

	return finding({
		id: `cluster:${index}:${members.map((m) => `${m.sourceFile}#${m.name}`).join("|")}`,
		code: CODE.Cluster,
		params: { count: members.length, confidence: `${conf(weakest)} (${pct(weakest)})` },
		left: place(members[0]),
		right: null,
		fix: asks.extractType(place(members[0]), place(members[1] ?? members[0]), []),
		decision: null,
		evidence: { names },
		members: members.map((m) => ({ ...place(m), side: SIDE.A })),
	});
};

// Every finding the run produced, in one flat list. The order is the reading
// order of the terminal report: verdicts (duplicate → extract → similar), then
// cross-file clusters, then what was filtered out.
const describeComp = (comp) => {
	const out = [];
	const order = { [TIER.Error]: 0, [TIER.Extract]: 1, [TIER.Warn]: 2 };
	const opts = { ignoredMembers: comp.ignoredMembers ?? [], tuning: comp.tuning ?? {} };
	const matches = [...(comp.matches ?? [])].sort(
		(a, b) =>
			(order[a.tier] ?? 3) - (order[b.tier] ?? 3) || (b.decision?.confidence ?? 0) - (a.decision?.confidence ?? 0),
	);
	for (const match of matches) out.push(pairFinding(match, opts));
	(comp.clusters ?? []).forEach((cluster, i) => out.push(clusterFinding(cluster, i)));
	(comp.dropped ?? []).forEach((d) => out.push(droppedFinding(d, opts)));

	return out;
};

export { describeComp, pairFinding, droppedFinding, clusterFinding, place, conf, pct };
