// The admin's OWN naming of routes — application policy, not a generic helper.
//
// Which trailing segment names an ACTION rather than a page ("create", "edit",
// "view"), that a `[id]` placeholder is dropped, and how a route is spelled are
// decisions about THIS admin: another application names its actions differently.
// So the rules live here, next to the two components that need them, and only
// the text primitives come from `@md-code/utils`: `splitWords` breaks a name at
// its capitals or its separator, `titleCase` capitalises the words it returns.
import { titleCase } from "@md-code/utils/text";
import type { WordsRule } from "@md-code/utils/text";

/** A trailing segment that names an ACTION, not a page: the page keeps its name. */
const SKIP_LAST = new Set(["create", "edit", "view"]);

/**
 * Every path segment as a readable label, in order. A dynamic part (`[id]`) is
 * dropped, the words of what is left are capitalised, and a LAST segment that
 * is only an action disappears.
 */
const readableSegments = (path: string, rule: WordsRule): string[] => {
	const segments = path.replace(/^\//, "").split("/");

	return segments.map((segment, index) => {
		const readable = titleCase(segment.replace(/\[.*?\]/, ""), rule);

		return index === segments.length - 1 && SKIP_LAST.has(readable.toLowerCase()) ? "" : readable;
	});
};

/**
 * A route path as a person reads it: `/blog/[id]/edit` → `"Blog"`.
 * Hyphens separate words; capitals are NOT word breaks, so the whole segment
 * reads as one name.
 */
function transformPathToReadableFormat(path: string): string {
	return readableSegments(path, { camel: false, separator: /-/ })
		.filter((segment) => segment !== "")
		.join(" ");
}

/**
 * A field or route name as a person reads it: `createdAt` → `"Created At"`,
 * `blog/[id]/view` → `"Blog"`. Capitals and hyphens both break words.
 */
function transformToReadableFormat(path: string): string {
	return readableSegments(path, { camel: true, separator: /[-\s]/ })
		.filter((segment) => segment !== "")
		.join(" ");
}

export { transformPathToReadableFormat, transformToReadableFormat };
