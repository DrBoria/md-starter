// ── LOCATION ────────────────────────────────────────────────────────────────
//
// A place in the source as one line of text: `path:line` when the line is known,
// the bare path otherwise, and a placeholder when even the path is missing.

/**
 * `location({ path: "a/b.ts", line: 12 })` → `"a/b.ts:12"`.
 * No line → `"a/b.ts"`. Nothing → `"—"`.
 */
const location = (place: { readonly path?: string | null; readonly line?: number | null } | null | undefined): string =>
	place?.line ? `${place.path}:${place.line}` : (place?.path ?? "—");

export { location };
