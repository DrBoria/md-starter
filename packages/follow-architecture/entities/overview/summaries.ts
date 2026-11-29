"use strict";

// THE overview's node / entity / rule summaries — what the browser renders
// for the declared architecture. DERIVED from their one producers
// (`buildNodes`, `buildEntities`, `buildRules`), so the Node builders and the
// browser screens read the same shapes. Plain JSON throughout.

import type { FieldValue } from "@md-code/follow-architecture/utils/field";
import type { Located } from "@md-code/follow-architecture/entities/facts";
import type { EntityDef, ReportObject } from "@md-code/follow-architecture/entities/architecture";

// A code window: the lines around a declaration, with its first line and
// whether the window was cut short.
type Snippet = { startLine: number; lines: string[]; truncated: boolean };

// One line range the entity's infer matched, RELATIVE to the snippet's first
// line, with WHY it matched.
type MatchedRange = { from: number; to: number; why: string };

// One real example of an entity: a piece of code from this repository. The
// `name`/`line` pair is the ONE located-facet shape every fact carries.
type EntityExample = Required<Pick<Located, "name" | "line">> & {
	file: string;
	rank: number;
	code: Snippet | null;
	matched: MatchedRange[];
};

// Where an entity may be declared: one row per node that gives it a home.
type EntityHome = { slug: string; paths: string[]; label: string; labels: string[] };

// One action an entity allows: who may do it, and how the code is reached without
// an import.
type EntityAction = {
	kind: string;
	of: string | null;
	from: string[];
	scopeAccess: { scope: string; segments: string[]; type?: string; entity?: string[] }[];
};

// The entity card: the entity's own identity (`slug`/`name` from the ONE entity
// contract), its infer as written, its report unwrapped to the two sentence
// fields the card shows, and the overview's own sections.
type EntitySummary = Pick<EntityDef, "slug" | "name"> & {
	infer: FieldValue;
	report: { message: string | null; fix: string | null };
	actions: EntityAction[];
	homes: EntityHome[];
	examples: EntityExample[];
	exampleCount: number;
};

// One declared node: its paths, allowed children, and the real files in it.
type NodeSummary = {
	slug: string;
	name: string;
	paths: string[];
	isFile: boolean;
	parents: string[];
	children: string[];
	report: string | null;
	files: string[];
	fileCount: number;
	lineCount: number;
	exampleFile: string | null;
	sample: ({ file: string } & Snippet) | null;
	entities: string[];
	closed?: boolean;
};

// One rule's condition lines and report.
type RuleCondition = { conditions: string[]; message: string | null; fix: FieldValue | ReportObject["fix"] };

type RuleSummary = {
	id: string;
	where: string[];
	ignore: string[];
	when: string[];
	dedupeBy: string[];
	report: string | null;
	infer: RuleCondition[];
	findingCount: number;
};

export type {
	Snippet,
	MatchedRange,
	EntityExample,
	EntityHome,
	EntityAction,
	EntitySummary,
	NodeSummary,
	RuleCondition,
	RuleSummary,
};
