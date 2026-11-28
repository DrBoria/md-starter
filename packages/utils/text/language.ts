// ── LANGUAGE OF A PATH ──────────────────────────────────────────────────────
//
// The language a code file is written in, as a plain lowercase name. The
// extension is the only thing that decides it; anything unknown — or no
// extension at all — counts as TypeScript, which is what a caller that wants to
// highlight an unknown file expects.

/** Extension (dot included) → language name. */
const LANGUAGES: Readonly<Record<string, string>> = {
	".ts": "typescript",
	".tsx": "tsx",
	".js": "javascript",
	".jsx": "jsx",
	".mjs": "javascript",
	".cjs": "javascript",
	".json": "json",
};

/** The language of a file with no known extension. */
const DEFAULT_LANGUAGE = "typescript";

/**
 * The language of `path` by its extension: `languageOf("a/b.tsx")` → `"tsx"`,
 * `languageOf("README")` → `"typescript"`.
 */
const languageOf = (path: string | null | undefined): string => {
	const match = String(path ?? "").match(/\.[a-z]+$/i);

	return LANGUAGES[(match ? match[0] : "").toLowerCase()] ?? DEFAULT_LANGUAGE;
};

export { languageOf };
