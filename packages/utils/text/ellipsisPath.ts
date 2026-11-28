// ── ELLIPSIS PATH ───────────────────────────────────────────────────────────
//
// The end of a path, prefixed with an ellipsis, so a long file name still fits a
// narrow column: kept segments are the last ones, because that is the part that
// names the file.

/**
 * The last `keep` segments of a slash-separated path:
 * `ellipsisPath("packages/components/atoms/Input/index.tsx", 2)` →
 * `"…/Input/index.tsx"`. A path with `keep` segments or fewer is returned whole.
 */
const ellipsisPath = (value: string | null | undefined, keep = 3): string => {
	const parts = String(value ?? "").split("/");
	if (parts.length <= keep) return String(value ?? "");

	return `…/${parts.slice(-keep).join("/")}`;
};

export { ellipsisPath };
