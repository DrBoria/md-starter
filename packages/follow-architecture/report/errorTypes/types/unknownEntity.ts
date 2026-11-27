"use strict";

// Nothing declares this kind of code here. One repair, because there is one
// thing the reader can do with code the architecture does not describe.

import { UNKNOWN_ENTITY } from "@md-code/follow-architecture/report/errorTypes/vocabulary/ids.js";
import { answerWhenAllPass } from "@md-code/follow-architecture/utils/qualified.js";
import type { UnknownEntityStory } from "@md-code/follow-architecture/entities/story.js";
import type { DecisionCtx, Places } from "@md-code/follow-architecture/entities/overview/decision.js";
import type { StatedRepair } from "@md-code/follow-architecture/entities/repair.js";

// The finding is an unclassified piece AND its box can be drawn: both guards must
// pass before the story is told (the shared qualified-answer walk).
const classify = (ctx: DecisionCtx, places: Places): UnknownEntityStory | null =>
	answerWhenAllPass(
		ctx,
		[(c) => /:unclassified:/.test(c.key ?? ""), (c) => Boolean(places.folderOf(c.ownerNode?.slug))],
		(c) => ({ type: UNKNOWN_ENTITY, from: places.folderOf(c.ownerNode?.slug), to: [] }),
	);

const message = (): null => null;

const fixes = (story: UnknownEntityStory): StatedRepair[] => [
	// `from` = the box the code sits in: the picture crosses it out, so "Delete"
	// is drawn, not only printed.
	{
		code: "delete",
		to: [],
		from: story.from,
		text: "Delete it — nothing in the architecture describes this code, so nothing may rely on it.",
	},
];

const __exported_label = "No entity describes this code";
export { UNKNOWN_ENTITY as id, __exported_label as label, classify, message, fixes };
