"use strict";

// The code sits where it may not: one destination (move) or many (split).
// Repairs are objects `{ code, text, to }` — the picture draws `to`.

import { WRONG_PLACEMENT } from "@md-code/follow-architecture/report/errorTypes/vocabulary/ids.js";
import type { WrongPlacementStory } from "@md-code/follow-architecture/entities/story.js";
import type { DecisionCtx } from "@md-code/follow-architecture/entities/overview/decision.js";
import type { StatedRepair } from "@md-code/follow-architecture/entities/repair.js";

// The destination is the STRUCTURED one the producer stated (`fix.location` →
// `plan.after`, a violation's `destination`), never a path scraped out of the
// sentence. Reading prose is how a folder-size finding — "send each file to its
// owner: … the feature's `store.ts`" — was drawn as a move of `packages/utils`
// into the root store: a repair no rule ever asked for.
const placeOf = (
	place: { node?: string | null } | null | undefined,
	fallback: string | null | undefined,
): string | null => place?.node ?? fallback ?? null;

const classify = (ctx: DecisionCtx): WrongPlacementStory | null => {
	const before = placeOf(ctx.plan?.before, ctx.ownerNode?.slug);
	const to = placeOf(ctx.plan?.after, null);
	if (!before || !to || to === before) return null;
	return {
		type: WRONG_PLACEMENT,
		shape: "move",
		from: before,
		to: [to],
		// A rule states a rule; a folder walk states where this file goes.
		rule: ctx.rule ?? null,
	};
};

// The engine's sentence names the piece; re-deriving a subject here would invent one.
const message = (): null => null;

const splitFix = (story: WrongPlacementStory, from: string, to: string[]): StatedRepair => {
	if (to.length === 1) {
		return {
			code: "split",
			to: story.to,
			text: `Split the file: the code that belongs in ${to[0]} goes there, the rest stays in ${from} — one file may hold one entity.`,
		};
	}
	return {
		code: "split",
		to: story.to,
		text: `Split the file by entity: the part that belongs in ${to.slice(0, -1).join(", ")} and ${to[to.length - 1]} moves there, the part that is allowed in ${from} stays — one file may hold one entity.`,
	};
};

const fixes = (story: WrongPlacementStory, ctx: DecisionCtx): StatedRepair[] => {
	const pathOf = (slug: string): string => ctx.places.pathOf(slug);
	const from = `\`${pathOf(story.from ?? "")}\``;
	const to = story.to.map((slug) => `\`${pathOf(slug)}\``);

	// A rule cannot be satisfied by moving a file: it describes a rule that
	// spans folders (`one file, one entity`), so the only repair is to divide it.
	if (story.rule) return [splitFix(story, from, to)];

	if (story.shape === "split") {
		return [
			{
				code: "split",
				to: story.to,
				text: `Divide the file: each part goes to its own destination (${to.join(", ")}), and nothing stays in ${from}.`,
			},
		];
	}
	return [{ code: "move", to: story.to, text: `Move the whole file to ${to[0]} — nothing of it stays in ${from}.` }];
};

const __exported_label = "The code is in the wrong place";
export { WRONG_PLACEMENT as id, __exported_label as label, classify, message, fixes };
