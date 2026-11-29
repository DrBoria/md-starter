import * as configError from "@md-code/follow-architecture/report/configErrors";
import { IGNORE_DIRS, IGNORE_PATHS } from "@md-code/follow-architecture/ignore";

// Glob → regex and the naming-convention placeholder machinery shared by
// every entity that matches file paths (nodes, rules, fileSpecs).

// Directories that never contain source code. The list lives in `ignore.ts`
// because the ESLint rule skips exactly the same folders; a repo may add more
// via `ignoreDirs`.
const DEFAULT_IGNORE_DIRS = IGNORE_DIRS;
// Repo-relative paths that are outside the contract, from the same list: the CLI
// and the rule skip them unless a caller adds its own `--ignore` / `ignores`.
const DEFAULT_IGNORE_PATHS = IGNORE_PATHS;
// Source extensions the TOOL scans by default. Scan scope is a tool concern, not
// architecture (the yaml must not carry it) — and it is an option, not a fact of
// the tool's code: `--ext <ext>` / the rule's `exts` add to this list.
// How much a folder has to look like a declared entity before a rule may offer it
// as a destination (see nodes/similar.js). A rule option; this is the default.
const DEFAULT_SIMILARITY = 0.6;

const DEFAULT_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".vue", ".svelte"];

// Brace expansion: `{a,b,c}` → alternation of the alternatives. Nested
// braces are not supported (no architecture needs them).
const expandBraces = (s: string): string[] => {
	const open = s.indexOf("{");
	if (open === -1) return [s];
	const close = s.indexOf("}", open);
	if (close === -1) return [s];
	const prefix = s.slice(0, open);
	const suffix = s.slice(close + 1);
	const parts = s
		.slice(open + 1, close)
		.split(",")
		.map((p) => p.trim());
	const out: string[] = [];
	for (const p of parts) for (const rest of expandBraces(prefix + p + suffix)) out.push(rest);
	return out;
};

const braceToken = (glob: string, i: number): { text: string; next: number } | null => {
	if (glob[i] !== "{") return null;
	const close = glob.indexOf("}", i);
	if (close === -1) return null;
	const alts = expandBraces(glob.slice(i, close + 1)).map((a) => globToRegex(a));
	return { text: alts.length > 1 ? `(?:${alts.join("|")})` : alts[0], next: close };
};

const globToken = (glob: string, i: number): { text: string; advance: number } => {
	const c = glob[i];
	if (glob.startsWith("**/", i)) return { text: "(?:.*/)?", advance: 3 };
	if (glob.startsWith("**", i)) return { text: ".*", advance: 2 };
	if (c === "*") return { text: "[^/]*", advance: 1 };
	if (c === "?") return { text: "[^/]", advance: 1 };
	if ("\\.+^$|()[]".includes(c)) return { text: `\\${c}`, advance: 1 };
	return { text: c, advance: 1 };
};

const globToRegex = (glob: string): string => {
	let out = "";
	for (let i = 0; i < glob.length; ) {
		const brace = braceToken(glob, i);
		if (brace) {
			out += brace.text;
			i = brace.next + 1;
			continue;
		}
		const tok = globToken(glob, i);
		out += tok.text;
		i += tok.advance;
	}
	return out;
};

// A placeholder is written IN the convention it asks for, so the convention is
// read off the name itself: `{kebab-case}` is kebab because it is spelled in
// kebab, and `{feature-name}` means the same thing for the same reason. There is
// no list of known conventions to keep in sync — add `{UPPER_CASE}`,
// `{snake_case}`, `{myCase}`, `{PascalCase}` and they all compile.
const CASES = {
	// lowercase, joined by dashes: `feature-name`
	kebab: "[a-z0-9]+(?:-[a-z0-9]+)*",
	// lowercase, joined by underscores: `feature_name`
	snake: "[a-z0-9]+(?:_[a-z0-9]+)*",
	// uppercase, joined by underscores: `FEATURE_NAME`
	screaming: "[A-Z0-9]+(?:_[A-Z0-9]+)*",
	// uppercase, joined by dashes: `FEATURE-NAME`
	screamingKebab: "[A-Z0-9]+(?:-[A-Z0-9]+)*",
	// one lowercase word, then capitals: `featureName`
	camel: "[a-z][a-zA-Z0-9]*",
	// a capitalised word: `FeatureName`, and `NAME`
	pascal: "[A-Z][a-zA-Z0-9]*",
};

const allMatch = (words: string[], re: RegExp): boolean => words.length > 0 && words.every((w) => re.test(w));

// The convention a placeholder NAME states, or null when it states none (a
// single word with mixed case, a digit-only name, anything unrecognised) — then
// the placeholder still captures, it just enforces nothing.
const underscoreConvention = (words: string[]): string | null => {
	if (allMatch(words, /^[A-Z0-9]+$/)) return CASES.screaming;
	if (allMatch(words, /^[a-z0-9]+$/)) return CASES.snake;
	return null;
};

const dashConvention = (words: string[]): string | null => {
	if (allMatch(words, /^[a-z0-9]+$/)) return CASES.kebab;
	if (allMatch(words, /^[A-Z0-9]+$/)) return CASES.screamingKebab;
	return null;
};

const conventionOf = (name: string): string | null => {
	if (name.includes("_")) return underscoreConvention(name.split("_"));
	if (name.includes("-")) return dashConvention(name.split("-"));
	if (/^[A-Z0-9]+$/.test(name)) return CASES.pascal; // `NAME`, `ID2`
	if (/^[a-z0-9]+$/.test(name)) return CASES.kebab; // `name` — kebab, snake and camel of one word agree
	if (/^[a-z][a-zA-Z0-9]*$/.test(name)) return CASES.camel; // `featureName`
	if (/^[A-Za-z0-9]+$/.test(name)) return CASES.pascal; // `FeatureName`

	return null;
};

const placeholderRe = (n: string): string => conventionOf(n) ?? "[^/]+";

// What a placeholder looks like inside a path template: `{kebab-case}`,
// `{camelCase}`, `{UPPER_CASE}`, `{anything-you-like}`.
const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_-]*)\}/g;

// The regex BODY a path template compiles to, plus the placeholder names it
// captured — the ONE implementation of "placeholders inside a glob", shared by
// patterns, node paths and node children. A placeholder is swapped for a sentinel
// before the glob is compiled so its own characters survive, then put back as a
// capture group of the convention it asks for.
// The same templates are compiled again and again: every file is matched against
// every node path, every finding against the rule's patterns. Compilation is pure
// (a template always yields the same body and names), so it is memoised; the
// produced expressions have no `g` flag, so one instance is safe to reuse.
// The memo is MODULE-wide and grows to the number of distinct templates the run
// meets (bounded by the working tree — a CLI run dies with it); the captured
// names are handed out READ-ONLY, so one caller cannot edit another's.
const bodies = new Map<string, { body: string; names: readonly string[] }>();

const patternBody = (pattern: string): { body: string; names: readonly string[] } => {
	const key = String(pattern);
	const cached = bodies.get(key);
	if (cached) return cached;

	const names: string[] = [];
	const glob = String(pattern)
		.replace(/\\/g, "/")
		.replace(PLACEHOLDER, (_, n: string) => {
			names.push(n);
			return `\u0000${n}\u0000`;
		});
	const body = globToRegex(glob).replace(
		/\u0000([A-Za-z][A-Za-z0-9_-]*)\u0000/g,
		(_, n: string) => `(${placeholderRe(n)})`,
	);
	const compiled = { body, names };
	bodies.set(key, compiled);

	return compiled;
};

const patterns = new Map<string, { re: RegExp; names: readonly string[] }>();

const compilePattern = (pattern: string): { re: RegExp; names: readonly string[] } => {
	const key = String(pattern);
	const cached = patterns.get(key);
	if (cached) return cached;

	const { body, names } = patternBody(pattern);
	const compiled = { re: new RegExp(`^${body}$`), names };
	patterns.set(key, compiled);

	return compiled;
};

const checkRegex = (p: string, where: string): void => {
	try {
		new RegExp(p);
	} catch (err) {
		const e: { message?: string } = err;
		throw configError.invalidPattern({ where, pattern: p, reason: e.message ?? String(e) });
	}
};

export {
	DEFAULT_EXTS,
	DEFAULT_SIMILARITY,
	DEFAULT_IGNORE_DIRS,
	DEFAULT_IGNORE_PATHS,
	globToRegex,
	conventionOf,
	placeholderRe,
	compilePattern,
	patternBody,
	PLACEHOLDER,
	expandBraces,
	checkRegex,
};
