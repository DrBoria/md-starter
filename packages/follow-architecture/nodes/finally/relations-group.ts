"use strict";

// One verdict per group of refused relations, built from facts and nothing
// else: the sentence (`relationMessage`), the repair, and one violation per
// line the group covers.

import { deepestMatch } from "@md-code/follow-architecture/entities/tree/index.js";
import { changesState } from "@md-code/follow-architecture/entities/kinds.js";
import { relationMessage } from "@md-code/follow-architecture/report/errorTypes/vocabulary/phrases.js";
import type { Arch, QueryFilter } from "@md-code/follow-architecture/entities/architecture.js";
import type { FileContext } from "@md-code/follow-architecture/entities/context.js";
import type { Violation } from "./violation";
import type { RelationToken as SharedToken } from "@md-code/follow-architecture/entities/token.js";

// A group of refusals that share one decision: same kind, same target entity,
// same what-was-done. The lines and pieces accumulate as edges join.
type RelationGroup = {
	kind: string;
	targetNode: string;
	allowedEntities: string[];
	sameEntities: string[];
	via: string[];
	route: string | null;
	dest: string | null;
	lines: number[];
	what: Set<string>;
	path: string | null;
	pieces: Map<string, string | null>;
	piece: string | null;
	pieceEntity: string | null;
	silent: boolean;
	filtered: boolean;
	self: boolean;
	fact: QueryFilter | null;
};

// The token the report renders: the fact, the subject, the route, the reason.
// The shape is the ONE contract in `entities/token` — the producer states the
// fields it builds, the report reads them as optional (a token may arrive
// partial). `scope` is a reader-side flag the producer never sets.
type RelationToken = Required<Pick<SharedToken, "code" | "via">> & {
	fact: QueryFilter | null;
	subject: Pick<Required<NonNullable<SharedToken["subject"]>>, "pieces" | "entities" | "plural">;
	why: Required<NonNullable<SharedToken["why"]>>;
};

// The owner entity of a state-changing relation's target — the report names it.
const ownerEntityOf = (g: RelationGroup, arch: Arch): string | null => {
	if (!changesState(g.kind)) return null;
	const owner = deepestMatch(String(g.path ?? ""), arch)?.node ?? null;

	return (owner?.entities ?? []).filter(Boolean)[0] ?? null;
};

// The fact with the owner entity attached — the report names it. A fact that is
// not a record carries nothing to attach to.
const factWithOwner = (g: RelationGroup, ownerEntity: string | null): QueryFilter | null => {
	if (!g.fact || typeof g.fact !== "object" || Array.isArray(g.fact)) return null;

	return { ...g.fact, ownerEntity };
};

// Why the relation is refused: nothing allows it, some entities do, or nobody may.
const whyCodeOf = (g: RelationGroup): string => {
	if (g.silent) return "silent";

	return g.allowedEntities.length ? "allowed" : "nobody";
};

const tokenOf = (g: RelationGroup, arch: Arch, fileEntities: readonly string[]): RelationToken => {
	const names = [...g.pieces.keys()];
	const entities = [...new Set([...g.pieces.values()].filter((r): r is string => Boolean(r)))];
	const ownerEntity = ownerEntityOf(g, arch);

	return {
		code: "relation.forbidden",
		fact: factWithOwner(g, ownerEntity),
		subject: { pieces: names, entities: names.length ? entities : [...fileEntities], plural: names.length > 1 },
		// The route the architecture DOES allow to the same code, if it names one.
		via: g.via?.[0] ?? g.route ?? null,
		why: {
			code: whyCodeOf(g),
			entities: g.allowedEntities,
			// The ones the rule limits to the SAME feature instance.
			sameEntities: g.sameEntities,
			self: Boolean(g.self),
			outward: Boolean(g.filtered),
			targetNode: g.targetNode ?? null,
		},
	};
};

// THE REPAIR for a relation the architecture refuses — always about the CODE,
// never about editing the rule: what to delete, or which of the code that MAY do
// it should own the line. A finding with no repair was a card with nothing to do
// (48 of them in one run).
const relationFix = (g: RelationGroup, token: RelationToken): { code: string; fix: string } => {
	const target = `\`${g.path ?? g.targetNode}\``;
	const kind = g.kind;
	const entities = token.why.entities;
	// The call itself is fine; the VALUE it was given is what the `except` refused.
	if (token.why.outward) {
		return {
			code: "rewrite",
			fix: `Keep this \`${kind}\` of ${target} and change what it is given: the rule's \`except\` refuses that value.`,
		};
	}
	if (!entities.length) {
		// Nothing declares who may do it — or nobody may: either way the line is the
		// thing that goes, and saying so is the whole advice.
		return {
			code: "remove",
			fix: `Delete this \`${kind}\` of ${target}: no code in this architecture is allowed to reach \`${g.targetNode}\` that way, so the line cannot be made legal where it stands.`,
		};
	}
	const who = entities.map((r) => `\`${r}\``).join(", ");

	return {
		code: "remove",
		fix: `Delete this \`${kind}\` of ${target}, or do it from ${who} — that is the only code that may ${kind} it${token.why.sameEntities.length ? ", and only in the same feature instance" : ""}.`,
	};
};

// One group → one verdict, carried on every line it covers.
const describeGroup = (g: RelationGroup, ctx: FileContext, arch: Arch, violations: Violation[]): void => {
	const token = tokenOf(g, arch, ctx.facts?.entities ?? []);
	const text = relationMessage(token, { file: ctx.rel });
	const lines = [...new Set(g.lines)].sort((a, b) => a - b);
	// ONE repair per group, carried on every line it covers: a finding without
	// a fix is a card with nothing to do.
	const repair = relationFix(g, token);
	for (const line of lines) {
		violations.push({
			kind: g.kind,
			targetNode: g.targetNode,
			targetPath: g.path,
			line,
			text,
			fix: repair.fix,
			ask: repair.code,
			destination: g.dest ?? null,
			token,
		});
	}
};

const describeGroups = (
	groups: ReadonlyMap<string, RelationGroup>,
	ctx: FileContext,
	arch: Arch,
	violations: Violation[],
): void => {
	for (const g of groups.values()) describeGroup(g, ctx, arch, violations);
};

export { describeGroups };
export type { RelationGroup, RelationToken };
