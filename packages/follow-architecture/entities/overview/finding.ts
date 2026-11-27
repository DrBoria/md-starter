"use strict";

// THE overview's enriched finding — what the browser renders for one violation.
// DERIVED from the one producer (`enrichFindings`), so the Node builder and the
// browser screens read the same shape. It is plain JSON: the story, the plan,
// the boundary and the repairs all travel through the payload unchanged.

import type { RelationToken } from "@md-code/follow-architecture/entities/token.js";
import type { Repair } from "@md-code/follow-architecture/entities/repair.js";
import type { Story } from "@md-code/follow-architecture/entities/story.js";
import type { Place } from "@md-code/follow-architecture/entities/place.js";
import type { FindingHighlight } from "@md-code/follow-architecture/entities/findings.js";
import type { Violation } from "@md-code/follow-architecture/nodes/finally/violation.js";

// The before/after plan: where the code is, where it belongs, and the relation
// it crossed (if any). `relation` is present only for a refused relation.
// `PlanPlace` is a conscious semantic alias over the shared `Place` (the plan
// vocabulary names ITS place), not a second shape — refactoring.md §6 aliases.
type PlanPlace = Place;
type PlanRelation = Place & { kind: string; line: number | null };
type Plan = {
	entity: string | null;
	before: PlanPlace | null;
	after: PlanPlace | null;
	target: PlanPlace | null;
	allowedImporters: string[];
	allowedGlobs: string[];
	relation?: PlanRelation;
	repair?: Repair;
	remove?: boolean;
};

// The boundary panel: WHO may reach the node the relation touched. The list is
// the engine's own verdict, never recomputed.
type Boundary = {
	targetNode: string;
	targetPaths: string[];
	ownerNode: string | null;
	ownerPaths: string[];
	summary: string;
	allowed: string[];
};

// The violation the finding carries (the engine's structured evidence) — the
// relation fields of the ONE violation contract, with the token typed as the
// report reads it.
type FindingViolation = Pick<Violation, "kind" | "targetNode" | "targetPath" | "line" | "destination"> & {
	token?: RelationToken | null;
};

type EnrichedFinding = {
	file: string;
	line: number;
	what: string | null;
	rule: string;
	key: string;
	dedupeKey: string;
	category: string;
	title: string;
	message: string;
	engineMessage: string;
	fixOptions: Repair[];
	errorType: string;
	ownerNode: string | null;
	nodeEntities: string[];
	ownerPaths: string[];
	entity: string | null;
	ruleId: string | null;
	violation: FindingViolation | null;
	boundary: Boundary | null;
	plan: Plan;
	story: Story;
	highlight: FindingHighlight | null;
};

export type { PlanPlace, PlanRelation, Plan, Boundary, FindingViolation, FindingHighlight, EnrichedFinding };
