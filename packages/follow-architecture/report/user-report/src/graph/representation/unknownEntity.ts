// Nothing declares this kind of code here: one box, crossed out. The drawing
// is the SHARED "no entity" mark — the same verdict the file-contents picture
// gives code no rule describes.
import { ids } from "@md-code/follow-architecture/report/user-report/src/graph/ids.js";
import { nameOf } from "@md-code/follow-architecture/report/user-report/src/graph/naming.js";
import type { Representation, Scene, Built } from "./contract";
import type { UnknownEntityStory } from "@md-code/follow-architecture/entities/story.js";

const isUnknownEntity = (story: Scene["story"]): story is UnknownEntityStory =>
	story.type === ids.UNKNOWN_ENTITY && Boolean(story.from);

const build = ({ story }: Scene): Built => {
	if (!isUnknownEntity(story)) return { edges: [], marks: {} };
	return { edges: [], marks: { [story.from ?? ""]: "wrong" } };
};

const caption = ({ story, nodes }: Scene): string => {
	if (!isUnknownEntity(story)) return "";
	return `✕ nothing in the architecture declares code like this in \`${nameOf(nodes, story.from)}\`: delete it, or move it into a folder whose code the architecture describes.`;
};

const unknownEntity: Representation = {
	key: ids.UNKNOWN_ENTITY,
	title: "No entity describes this code",
	handles: isUnknownEntity,
	build,
	caption,
};

export { unknownEntity };
