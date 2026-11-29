"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { pipe, map, filter, flatMap } from "remeda";

import { buildTree, matchers } from "./entities/tree";
import { normalizeEntities } from "./code-entities/entities";
import { normalizeRule } from "./rules/normalize";
import { normalizeAliases } from "./aliases";
import { checkFile } from "./pipeline";
import { runIndexed, type RunStats } from "./index-run";
import { prepareUsage } from "./usage-prepare";
import { compactionLine } from "./fa-store";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "./utils/pattern";
import { renderReport, renderNotices } from "./report/cli-report";
import { openRun, endRun, wholeRepoProject } from "./scan-run";
import { takeNotices } from "./report/notices";
import { collectOverviewData as collectRaw, writeOverview as writeRaw } from "./report/user-report";
import { toRel } from "./utils/imports";
import { collectFiles } from "./utils/files";
import { parseArgs, type Args } from "./args";
import { keyedDefs } from "./utils/keyed";
import { isObj, type FieldValue } from "./utils/field";
import { SCHEMA } from "./entities/schema";
import * as configError from "./report/configErrors";
import * as yaml from "js-yaml";
import type { Project } from "ts-morph";
import type { Arch, RawArch, RawNode } from "./entities/architecture";
import type { ScanScope } from "./fa-index";
import type { Finding } from "./entities/findings";
import type { SeenStore } from "./utils/seen";
import type { RuleOptions } from "./config-options";

// The report layer owns its payload; the input contract is the ONE entity
// (`entities/overview`), so the rule path and the CLI hand it the same shape.
const collectOverviewData = collectRaw;
const writeOverview = writeRaw;

// The nodes section as a list — the shared list-or-map walk, the same one the
// tree builder reads.
const nodesOf = (raw: RawArch): RawNode[] => keyedDefs(raw.nodes).filter((n): n is RawNode => n != null);

// Every rule id must be unique, and every entity a node names must exist —
// a typo would otherwise give a home to an entity nothing ever infers.
const checkBuilt = (arch: Pick<Arch, "rules" | "entities" | "nodes">): void => {
	const ids = arch.rules.map((i) => i.id);
	if (new Set(ids).size !== ids.length) throw configError.duplicateRuleIds(ids);
	const known = new Set(Object.keys(arch.entities));
	for (const entity of Object.keys(arch.nodes.entityHomes)) {
		if (!known.has(entity)) throw configError.nodeEntityUnknown(entity);
	}
};

// What `buildArchitecture` reads: the architecture's own sections, all
// optional. The rule's options bag carries the same sections beside the tool's
// own keys, so it is accepted too — the normalizers validate every section and
// ignore what is not theirs.
type ArchSections = Pick<RawArch, "nodes" | "entities" | "rules" | "aliases" | "report">;

// The tool's own option keys travel in the same bag as the architecture
// sections (the ESLint rule hands both). They are not sections, and are not
// shown in the section dictionary.
const TOOL_KEYS = new Set<string>([
	"config",
	"configs",
	"include",
	"exts",
	"similarity",
	"barrelDepth",
	"ignoreDirs",
	"ignores",
	"exportPath",
	"file",
	"report",
]);

// Old vocabulary is rejected BY NAME — the reader is shown the sections and
// their meanings, never a guess at what an old key used to mean. `role` on a
// node or in a `where` entry, `codeRole` as a filter key, and `$codeRole` as a
// reference are all caught here, before any normalizer can silently ignore them.
const walkVocabulary = (value: FieldValue): void => {
	if (typeof value === "string") {
		if (value.includes("$codeRole")) throw configError.legacyReference({ ref: "$codeRole" });
		return;
	}
	if (Array.isArray(value)) {
		for (const item of value) walkVocabulary(item);
		return;
	}
	if (!isObj(value)) return;
	for (const [key, item] of Object.entries(value)) {
		if (key === "role") throw configError.legacyRoleKey();
		if (key === "codeRole") throw configError.legacyFilterKey();
		walkVocabulary(item);
	}
};

const assertCurrentVocabulary = (raw: RawArch): void => {
	for (const key of Object.keys(raw)) {
		if (SCHEMA.top.includes(key) || TOOL_KEYS.has(key)) continue;
		throw configError.unknownTopKey({ key });
	}
	walkVocabulary(raw as unknown as FieldValue);
};

const buildArchitecture = (raw: ArchSections | null | undefined): Arch => {
	if (!isObj(raw)) throw configError.notAnObject();
	const config: RawArch = raw;
	assertCurrentVocabulary(config);
	if (!nodesOf(config).length) throw configError.withoutNodes();
	// The alias map is read ONCE, before anything that can name a place: node
	// names, rule globs, `location` filters and the import resolver all ask the
	// same `utils/aliases` reader, so a specifier means the same everywhere.
	const aliases = normalizeAliases(config.aliases ?? {});
	const entities = config.entities ? normalizeEntities(config.entities, aliases) : {};
	const tree = buildTree(config.nodes, aliases);
	const rules = pipe(
		config.rules ?? [],
		map((i) => normalizeRule(i, new Set(Object.keys(entities)), aliases)),
	);
	const arch: Arch = {
		nodes: tree,
		entities,
		rules,
		aliases,
		// The config as written, for consumers that show it back (the overview).
		raw: config,
	};
	checkBuilt(arch);

	return arch;
};

// An architecture file is DATA — YAML or JSON. JSON is valid YAML, so the
// extension decides nothing and there is ONE parser. The parser's answer is
// plain data; the typed view is taken here at the boundary (the same pattern
// the tree uses for the structure renders), and `buildArchitecture` validates
// it — a non-object is not a config, and says so.
const parseArchitecture = (text: string, file: string): RawArch => {
	try {
		const loaded: RawArch = yaml.load(text, { filename: file });

		return loaded;
	} catch (error) {
		const e: { reason?: string; message?: string; mark?: { line: number; column: number } } = error;
		throw configError.unparseable({ reason: describeParse(e) });
	}
};

// Where the file itself is wrong — a missing comma, a tab used as indentation.
// The parser knows the position; the reader needs it, so it travels in the
// sentence.
const describeParse = (error: {
	reason?: string;
	message?: string;
	mark?: { line: number; column: number };
}): string => {
	const reason = String(error.reason ?? error.message ?? error).split("\n")[0];
	const at = error.mark ? ` (line ${error.mark.line + 1}, column ${error.mark.column + 1})` : "";

	return `${reason}${at}`;
};

// Every failure between "here is a path" and "here is a usable architecture"
// happens inside ONE call, so the file is named in ONE place: the sentence says
// what the key claims, but only the path says which architecture to open. A
// config error stays a sentence; a bug keeps its stack and never pretends to be
// about the config.
const naming = (file: string, run: () => Arch): Arch => {
	try {
		return run();
	} catch (error) {
		const e: { isConfigError?: boolean; message?: string } = error;
		if (e.isConfigError) e.message = `${e.message}\n  in ${file}`;
		throw error;
	}
};

const readConfigText = (file: string): string => {
	try {
		return fs.readFileSync(file, "utf8");
	} catch (error) {
		const e: { code?: string } = error;
		throw configError.unreadable({ code: e.code });
	}
};

// A config may arrive as a path, as the raw object, or as the rule's own
// options bag (which carries the architecture's sections beside the tool's).
// All three are read here: a `file` key names a path to load; anything else is
// built from the sections it carries. The sections view is taken at this
// boundary — the record's keys are the data the normalizers validate.
const loadArchitecture = (config: string | RawArch | RuleOptions | null | undefined): Arch => {
	if (isObj(config) && typeof config.file === "string") return loadArchitecture(config.file);
	if (typeof config !== "string") {
		const sections: ArchSections = config ?? {};

		return buildArchitecture(sections);
	}
	const file = path.resolve(process.cwd(), config);

	return naming(file, () => buildArchitecture(parseArchitecture(readConfigText(file), file)));
};

// `--barrel-depth <n>`: a positive integer, or the reader is told why not.
const barrelDepthArg = (raw: string): number => {
	const depth = Number(raw);
	if (!Number.isInteger(depth) || depth < 1) throw configError.limitNotPositiveInteger({ key: "--barrel-depth", value: raw });

	return depth;
};

// One `--files` entry: a FILE, or a FOLDER with the scanned files it holds.
// A folder used to match nothing — the entry was dropped for not being a file and
// the report came back empty. `scanned` is the universe, so a folder can never
// pull in a file the scan does not read.
const filesOfEntry = (repoRoot: string, scanned: readonly string[], entry: string): string[] => {
	const abs = path.resolve(repoRoot, entry);
	if (!fs.existsSync(abs)) return [];
	if (fs.statSync(abs).isFile()) return [abs];
	const prefix = abs.endsWith(path.sep) ? abs : `${abs}${path.sep}`;

	return scanned.filter((file) => file.startsWith(prefix));
};

// The files a run checks: `--files` restricts the scan to the given files
// (agent stop-hooks lint only changed files); otherwise every scanned file.
const collectedFiles = (
	repoRoot: string,
	scanned: readonly string[],
	files: readonly string[],
): { abs: string; rel: string }[] => {
	if (files.length) {
		return pipe(
			files,
			flatMap((entry) => filesOfEntry(repoRoot, scanned, entry)),
			map((abs) => ({ abs, rel: toRel(repoRoot, abs) })),
		);
	}

	return pipe(
		scanned,
		map((abs) => ({ abs, rel: toRel(repoRoot, abs) })),
	);
};

// The run's findings: every checked file, one shared dedupe store. The files are
// checked against the ONE project over the scan — `references` asks across files,
// so a per-file project would answer "nobody uses this" for a name the rest of
// the repo calls.
// What the index did, for `FA_INDEX_VERBOSE`; a failed write is always reported,
// because the run then keeps its findings but forgets them.
const reportIndex = (stats: RunStats, file: string | undefined): void => {
	if (process.env.FA_INDEX_VERBOSE) {
		console.error(
			`fa index: ${stats.mode} stale=${stats.stale} zone=${stats.zone} extracted=${stats.extracted} written=${stats.written} chunks=${stats.chunks} compacted=${stats.compactions} pruned=${stats.pruned} bytes=${stats.bytes}`,
		);
	}
	if (stats.warning !== null) console.error(`follow-architecture: ${stats.warning}`);
	// Not a failure: the records are in the file and the file keeps its size. Said
	// once per run, in the index's words, only when there is a file to name.
	if (stats.compactionWarning !== null && file !== undefined)
		console.error(`follow-architecture: ${compactionLine(file, stats.compactionWarning)}`);
};

// The files `--files` named that the scan never saw: those are checked the plain
// way, because nothing about them is in the index.
const outsideOf = (
	files: readonly { abs: string; rel: string }[],
	shouldCheck: (rel: string) => boolean,
	inside: ReadonlySet<string>,
): readonly { abs: string; rel: string }[] => pipe(files, filter((f) => shouldCheck(f.rel) && !inside.has(f.abs)));

const runFindings = (
	files: readonly { abs: string; rel: string }[],
	run: {
		arch: Arch;
		repoFiles: string[];
		shouldCheck: (rel: string) => boolean;
		scanned: readonly string[];
		scope: ScanScope;
		index: string | undefined;
		usage: string | undefined;
	},
): { findings: Finding[]; orphans: string[] } => {
	const dedupe: SeenStore = new Map();
	// The scan's own answers first: with an index the run reads what it already
	// knows and only looks at what changed. Null means this run has no usable
	// index, and the plain path below reads every file.
	// `--files` narrows what is REPORTED, not what the repo answers: the index still
	// covers every scanned file, so a dependency outside the list is still known.

	const reported = new Set(
		pipe(
			files,
			filter((f) => run.shouldCheck(f.rel)),
			map((f) => f.rel),
		),
	);
	const indexed = runIndexed({
		arch: run.arch,
		repoFiles: run.repoFiles,
		absFiles: run.scanned,
		scope: run.scope,
		option: run.index,
		usage: run.usage,
		dedupe,
		shouldCheck: (abs) => reported.has(toRel(run.arch.repoRoot ?? ".", abs)),
	});
	if (indexed !== null) reportIndex(indexed.stats, run.index);
	// Who answers `references`, and — for the plain path below, which reads every
	// file — the name counts that answer it without a project.
	prepareUsage(run.usage, run.arch.repoRoot ?? ".", run.repoFiles);
	const project = wholeRepoProject();
	// `--files` may name a file outside the scan scope: that one is checked the
	// plain way, exactly as before.
	const inside = new Set(run.scanned);
	const outside = indexed === null ? [] : outsideOf(files, run.shouldCheck, inside);
	const findings =
		indexed !== null
			? [
					...indexed.findings,
					...pipe(
						outside,
						flatMap((f) => checkFile(f.abs, run.arch, project, run.repoFiles, dedupe)),
					),
				]
			: pipe(
					files,
					filter((f) => run.shouldCheck(f.rel)),
					flatMap((f) => checkFile(f.abs, run.arch, project, run.repoFiles, dedupe)),
				);
	const orphans = pipe(
		files,
		filter((f) => !run.shouldCheck(f.rel)),
		map((f) => f.rel),
		(r) => [...r].sort(),
	);

	return { findings, orphans };
};

const writeOverviewReport = (
	args: { overview: string; check: boolean },
	run: {
		arch: Arch;
		findings: Finding[];
		orphans: string[];
		repoFiles: string[];
		repoRoot: string;
		configPath: string | undefined;
		project: Project;
	},
): number => {
	const data = collectOverviewData({
		arch: run.arch,
		findings: run.findings,
		orphans: run.orphans,
		files: run.repoFiles,
		repoFiles: run.repoFiles,
		repoRoot: run.repoRoot,
		architecturePath: typeof run.configPath === "string" ? run.configPath : null,
		project: run.project,
	});
	const written = writeOverview(data, path.resolve(run.repoRoot, args.overview));
	console.log(
		`wrote ${path.relative(run.repoRoot, written.path)} (${run.findings.length} findings, ${Math.round(written.bytes / 1024)} kB)`,
	);
	const caveats = renderNotices(takeNotices());
	if (caveats) console.log(caveats);

	return args.check && run.findings.length > 0 ? 1 : 0;
};

const writeTextReport = (
	args: { out: string | null | undefined; check: boolean },
	run: { findings: Finding[]; orphans: string[]; repoRoot: string },
): number => {
	const rewritten = renderReport(run.findings, run.repoRoot, { orphans: run.orphans });
	const text = `${rewritten}${renderNotices(takeNotices())}`;
	if (args.out) {
		fs.writeFileSync(args.out, text);
		console.log(`wrote ${args.out} (${run.findings.length} findings)`);
	} else {
		console.log(text);
	}

	return args.check && run.findings.length > 0 ? 1 : 0;
};

const configOf = (args: Args, cwd: string): string | null | undefined =>
	typeof args.config === "string" ? path.resolve(cwd, args.config) : args.config;

// ONE DIRECTORY, ONE NAME. The index is keyed by the repo root, and the same
// directory answers to several names: a symlinked home reaches it as `/home/...`
// or as `/var/home/...`, and the CLI and the editor's server each pick their own.
// An index written under one spelling was foreign under the other, so the rule
// silently re-read the whole repo on its first pull — a `--config` path the shell
// spelled one way and the server another were two repos. Both entry points
// canonicalise the root BEFORE it becomes a file path, so the file, the header and
// every abs path in it agree.
const canonicalRoot = (dir: string): string => {
	try {
		return fs.realpathSync(dir);
	} catch {
		return dir;
	}
};

// The repo starts where the architecture file is — the SAME anchor the ESLint
// rule uses — so `--config ../arch.yaml` scans the repo that file describes.
// An explicit `--cwd` still decides where the scan begins.
const repoOf = (args: Args, cwd: string): string => {
	if (typeof args.config !== "string" || args.cwd != null) return canonicalRoot(cwd);

	return canonicalRoot(path.dirname(path.resolve(cwd, args.config)));
};

const main = (argv: string[]): number => {
	const args = parseArgs(argv);
	if (args.help) {
		console.log(
			"usage: follow-architecture [--config <path>] [--ext <.ext>]... [--ignore <glob>]... [--ignore-dir <name>]... [--files <path>]... [--out <path>] [--overview [path]] [--index <path|off>] [--usage <checker|index>] [--barrel-depth <n>] [--check]",
		);

		return 0;
	}
	const cwd = path.resolve(args.cwd ?? process.cwd());
	const configPath = configOf(args, cwd);
	const repoRoot = repoOf(args, cwd);
	const arch = loadArchitecture(configPath);
	arch.repoRoot = repoRoot;
	// How far a name may travel through barrels before the walk stops. A TOOL
	// option (`--barrel-depth`, the rule's `barrelDepth`), never a config section:
	// where a name is judged is the law, not a per-repo budget.
	if (args.barrelDepth !== undefined) arch.barrelDepth = barrelDepthArg(args.barrelDepth);
	const shouldCheck = matchers(arch);
	// Scan scope is the TOOL's: its defaults, extended by `--ext`, never by the
	// architecture (which describes code, not how to find it).
	const exts = [...new Set([...DEFAULT_EXTS, ...(args.ext ?? [])])];
	const ignoreDirs = [...new Set([...DEFAULT_IGNORE_DIRS, ...(args.ignoreDir ?? [])])];
	// Repo-relative paths the tool does not read at all — the apps, the platform
	// packages and the tooling outside the contract — extended by `--ignore`.
	const ignoreGlobs = [...new Set([...DEFAULT_IGNORE_PATHS, ...(args.ignore ?? [])])];
	// ONE walk: the scan list, the repo file list and the ts-morph project are the
	// same set of files. `references` asks who uses a name ACROSS files.
	const scanned = collectFiles(repoRoot, { exts, ignoreDirs, ignoreGlobs });
	// The scan's file list decides which project holds what: per-file work reads the
	// shards this run opens, whole-repo questions read the one project over `scanned`.
	openRun({ repoRoot, arch, absFiles: scanned });
	const collected = collectedFiles(repoRoot, scanned, args.files);
	// `repoFiles` is the FULL repo file list (for import resolution and folder
	// facts), even when `--files` restricts which files are CHECKED.
	const repoFiles = pipe(
		scanned,
		map((abs) => toRel(repoRoot, abs)),
	);
	const scope = { exts, ignoreDirs, ignoreGlobs };
	const { findings, orphans } = runFindings(collected, {
		arch,
		repoFiles,
		shouldCheck,
		scanned,
		scope,
		index: args.index,
		usage: args.usage,
	});
	const code = args.overview
		? writeOverviewReport(
				{ overview: args.overview, check: args.check },
				{ arch, findings, orphans, repoFiles, repoRoot, configPath, project: wholeRepoProject() },
			)
		: writeTextReport({ out: args.out, check: args.check }, { findings, orphans, repoRoot });
	endRun();

	return code;
};

export { main, loadArchitecture, buildArchitecture, canonicalRoot, repoOf };
