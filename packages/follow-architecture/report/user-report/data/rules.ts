"use strict";

// The entry labeller is the engine's — a `where` reads the same in the report as
// it does in the rule.
import { labelOf } from "@md-code/follow-architecture/entities/location.js";
import { describeQuery } from "@md-code/follow-architecture/report/user-report/shared/describe.js";
import { isObj, fieldOf, type FieldValue } from "@md-code/follow-architecture/utils/field.js";
import { stringField } from "@md-code/follow-architecture/utils/read-field.js";
import type { Arch, Rule, ReportValue, WhereEntry } from "@md-code/follow-architecture/entities/architecture.js";
import type { Finding } from "@md-code/follow-architecture/entities/findings.js";
import type { RuleSummary, RuleCondition } from "@md-code/follow-architecture/entities/overview/summaries.js";

// Rule summaries: the YAML `infer` block is a nested query object.
// The overview turns each one into a short, readable condition so a reader can
// tell what the rule actually demands. `where` and `ignore` are labelled by the
// same describer the engine uses — never `String(entry)`.

const IGNORED = ["report", "message", "fix", "key", "line"];

const describeCondition = (query: FieldValue): string[] => describeQuery(query, { ignore: IGNORED, setValue: "" });

// The report text a rule states: a bare string, or `{ description | message }`.
const reportMessage = (report: ReportValue | FieldValue): string | null => {
	if (typeof report === "string") return report;
	if (!isObj(report)) return null;
	const desc = report.description;
	const msg = report.message;
	return (typeof desc === "string" ? desc : "") || (typeof msg === "string" ? msg : "") || null;
};

const summarizeRule = (entry: FieldValue, inv: Rule): RuleCondition => {
	const report: ReportValue | FieldValue = isObj(entry) ? fieldOf(entry, "report") : inv.report;
	return {
		conditions: describeCondition(entry ?? {}),
		message: reportMessage(report),
		fix: (isObj(report) ? report.fix : null) ?? null,
	};
};

const labelsOf = (entries: readonly WhereEntry[] | null | undefined): string[] => (entries ?? []).map(labelOf);

// The raw rule by id, for the `when` block the built model does not carry.
const rawWhen = (raw: FieldValue): string[] => {
	const when = isObj(raw) ? fieldOf(raw, "when") : null;
	return when ? describeCondition(when) : [];
};

const ruleSummary = (inv: Rule, raw: FieldValue, counts: Map<string, number>): RuleSummary => ({
	id: inv.id,
	where: labelsOf(inv.where),
	ignore: labelsOf(inv.ignore),
	when: rawWhen(raw),
	dedupeBy: labelsOf(inv.dedupeBy),
	report: reportMessage(inv.report),
	infer: (inv.infer ?? []).map((e) => summarizeRule(e, inv)),
	findingCount: counts.get(inv.id) ?? 0,
});

const buildRules = (arch: Arch, findings: readonly Finding[]): RuleSummary[] => {
	const rawList = arch.raw.rules ?? [];
	const rawById = new Map(rawList.map((i) => [String(isObj(i) ? fieldOf(i, "id") : ""), i]));
	const counts = new Map<string, number>();
	for (const f of findings) {
		const id = /^rule:([^:]+)/.exec(stringField(f, "dedupeKey") || stringField(f, "key"))?.[1];
		if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
	}

	return arch.rules.map((inv) => ruleSummary(inv, rawById.get(inv.id) ?? null, counts));
};

export { buildRules, describeCondition };
