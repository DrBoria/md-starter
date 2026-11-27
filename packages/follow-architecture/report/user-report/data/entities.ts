"use strict";

// Code-entity summaries: the entity's identity, its infer as written, its report
// unwrapped to the two sentence fields the card shows, what may be DONE with
// code of this entity, where it may live, and the real examples from this repo.

import { labelOf } from "@md-code/follow-architecture/entities/location.js";
import { keyedDefs } from "@md-code/follow-architecture/utils/keyed.js";
import { fieldOf, isObj, type FieldValue } from "@md-code/follow-architecture/utils/field.js";
import { stringField } from "@md-code/follow-architecture/utils/read-field.js";
import { readWhen } from "@md-code/follow-architecture/utils/read-when.js";
import { collectExamples } from "./entity-examples";
import type { Arch, RawEntity, EntityDef } from "@md-code/follow-architecture/entities/architecture.js";
import type {
	NodeSummary,
	EntitySummary,
	EntityHome,
	EntityAction,
} from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { OverviewInput } from "@md-code/follow-architecture/entities/overview/input.js";

// The entities section as written: a list of `{ slug, … }` or a map keyed by
// slug — the ONE keyed-section reader answers both.
const rawEntities = (raw: Arch["raw"]["entities"]): Map<string, RawEntity> => {
	const defs = keyedDefs(raw);
	const out = new Map<string, RawEntity>();
	for (const def of defs) {
		if (!isObj(def)) continue;
		const slug = stringField(def, "slug");
		if (slug) out.set(slug, def);
	}
	return out;
};

// The report as written: a sentence, or `{ description | message, fix }`.
const messageOf = (report: FieldValue): string | null =>
	readWhen(
		report,
		isObj,
		(r) => stringField(r, "description", stringField(r, "message")) || null,
		typeof report === "string" ? report : null,
	);

const reportOf = (rawDef: FieldValue): EntitySummary["report"] => {
	const report = fieldOf(rawDef, "report");
	const fix = fieldOf(report, "fix");
	const fixText = typeof fix === "string" ? fix : stringField(fix, "message") || null;
	return { message: messageOf(report), fix: fixText };
};

// What may be DONE with code of this entity, and by whom. A custom action name
// (`emit: { of: call }`) states which fact class it is checked against.
const actionsOf = (def: EntityDef): EntityAction[] =>
	Object.entries(def.actions ?? {}).map(([kind, action]) => ({
		kind,
		of: action.of ?? null,
		from: (action.where ?? []).map(labelOf),
		scopeAccess: action.scopeAccess ?? [],
	}));

// Where code of this entity may be declared — ONE row per node: a folder that
// declares the entity twice is still one place.
const addLabel = (home: EntityHome, template: string): void => {
	if (template && !home.labels.includes(template)) home.labels.push(template);
};

const homesOf = (slug: string, arch: Arch, nodeBySlug: Map<string, NodeSummary>): EntityHome[] => {
	const homes: EntityHome[] = [];
	for (const h of arch.nodes.entityHomes[slug] ?? []) {
		const seen = homes.find((x) => x.slug === h.node);
		if (seen) {
			addLabel(seen, h.template);
			continue;
		}
		const node = h.node ? nodeBySlug.get(h.node) : undefined;
		homes.push({
			slug: h.node ?? "",
			paths: node?.paths ?? [],
			label: h.template,
			labels: h.template ? [h.template] : [],
		});
	}
	return homes;
};

const entitySummary = (
	slug: string,
	def: EntityDef,
	ask: {
		arch: Arch;
		raw: Map<string, RawEntity>;
		examples: ReturnType<typeof collectExamples>;
		nodeBySlug: Map<string, NodeSummary>;
	},
): EntitySummary => {
	const rawDef = ask.raw.get(slug) ?? {};
	const bucket = ask.examples.get(slug) ?? { list: [], overflow: 0 };
	return {
		slug,
		name: def.name ?? slug,
		infer: fieldOf(rawDef, "infer") ?? def.infer ?? null,
		report: reportOf(rawDef),
		actions: actionsOf(def),
		homes: homesOf(slug, ask.arch, ask.nodeBySlug),
		examples: bucket.list,
		exampleCount: bucket.list.length + bucket.overflow,
	};
};

type EntitiesAsk = Pick<OverviewInput, "arch" | "files" | "repoRoot" | "repoFiles" | "project"> & {
	nodes?: NodeSummary[];
};

const buildEntities = (ask: EntitiesAsk): EntitySummary[] => {
	const { arch, nodes } = ask;
	const raw = rawEntities(arch.raw?.entities);
	const examples = collectExamples(ask);
	const nodeBySlug = new Map((nodes ?? []).map((n) => [n.slug, n]));
	return Object.entries(arch.entities ?? {}).map(([slug, def]) =>
		entitySummary(slug, def, { arch, raw, examples, nodeBySlug }),
	);
};

export { buildEntities };
