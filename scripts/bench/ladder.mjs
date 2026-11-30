#!/usr/bin/env node
// The stand ladder of BENCH-1 (PLAN-REMAINING.md §3, stage B0): run the four rules
// over a stand exactly the way a consumer runs them — the workspace builds out of
// `packages/*/dist`, wired through the two public seams (`products.configure()` for
// the three uniqueness rules, `fa.configs.with()` for the architecture rule) — and
// count what it costs.
//
//   node scripts/bench/ladder.mjs <stand|all> [--modes A,B,C] [--variants all,uu,cu,eu,fa]
//        [--heap 4096] [--pages]
//
// Modes:
//   A — the index is removed, the four CLIs build it, then ONE ESLint run with all
//       four rules on. This is the consumer's shape: index once, lint once.
//   B — the index is removed before EACH tool: that tool's CLI indexes alone and its
//       rule runs alone (the other three off in a generated sibling config). This is
//       the per-tool cost of the same stand.
//   C — the four rules again on the index as it stands, i.e. warm.
//
// Goldens: per rule, the sorted list of `rel path:line:hash(message)` out of the
// ESLint JSON. A, B and C must produce the same list, otherwise the index is lying.
//
// Writes only under `reports/bench/`: `<stand>/eslint.config.mjs` (generated), the
// index, one log per process, the ESLint JSON, `summary.json`, and the table in
// `reports/bench/LADDER.md`. Nothing of the project itself is touched.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import {
	ARCHITECTURE,
	DEFAULT_IGNORE,
	FA_PLUGIN,
	MD,
	OUT,
	RULE,
	STANDS,
	TOOL_BIN,
	distStamp,
	indexFileOf,
	faIndexFileOf,
	outOf,
	resolveStand,
	rootOf,
} from "./stands.mjs";

// `products.js` returns NO products when this is "0" (`pnpm lint` sets it for the
// per-package phase): a measurement must never inherit that switch.
process.env.LINT_PRODUCTS = "1";

// The two options: the value flags and the boolean ones. Anything else is a mistake
// worth failing on — a silently ignored `--mode A` measures nothing.
const VALUE_FLAGS = new Set(["--modes", "--variants", "--heap"]);
const BOOL_FLAGS = new Set(["--pages"]);
const USAGE = "usage: node scripts/bench/ladder.mjs <stand|all> [--modes A,B,C] [--variants all,uu,cu,eu,fa] [--heap 4096] [--pages]";

const argv = process.argv.slice(2);

const optionOf = (flag, fallback) => {
	const at = argv.indexOf(flag);

	return at === -1 ? fallback : (argv[at + 1] ?? fallback);
};

const words = [];
for (let i = 0; i < argv.length; i += 1) {
	const word = argv[i];
	if (VALUE_FLAGS.has(word)) {
		if (argv[i + 1] === undefined) fail(`${word} needs a value\n${USAGE}`);
		i += 1;
		continue;
	}
	if (BOOL_FLAGS.has(word)) continue;
	if (word.startsWith("--")) fail(`unknown option ${word}\n${USAGE}`);
	words.push(word);
}

const MODES = optionOf("--modes", "A").split(",").filter(Boolean);
const VARIANTS = optionOf("--variants", "all,uu,cu,eu,fa").split(",").filter(Boolean);
const HEAP = optionOf("--heap", "4096");
const PAGES = argv.includes("--pages");

function fail(message) {
	console.error(message);
	process.exit(2);
}

for (const mode of MODES) if (!["A", "B", "C"].includes(mode)) fail(`unknown mode "${mode}"; known: A, B, C`);
for (const variant of VARIANTS) if (!["all", "uu", "cu", "eu", "fa"].includes(variant)) fail(`unknown variant "${variant}"`);
if (!/^\d+$/.test(HEAP)) fail(`--heap must be a number of MB, got "${HEAP}"`);
if (words.length === 0) fail(`no stand given\n${USAGE}`);

// "all" means the four rules end to end; a bare tool list narrows the ladder to those
// tools (the index still gets every section the listed CLIs write).
const WANT_ALL = VARIANTS.includes("all");
const TOOLS = WANT_ALL ? ["uu", "cu", "eu", "fa"] : VARIANTS;

// The one directory each tool is called about: `--roots`/`--app-roots`/`--files` stay
// relative to the stand root, because that is the cwd of every process.
const dirsOf = (stand) => stand.dirs;

// ── the environment the consumers get ────────────────────────────────────────

// The ESLint the project pins, out of the pnpm store. The packages link
// `eslint@9.39.5_jiti@2.7.0` (the version with the peer the workspace uses), so that
// link is asked first; the plain `eslint@9.39.5*` store directories are the fallback
// the brief names. All of them are the same 9.39.5.
const findEslint = () => {
	const store = path.join(MD, "node_modules", ".pnpm");
	const linked = [path.join(MD, "packages", "config", "node_modules", "eslint", "bin", "eslint.js"), path.join(MD, "node_modules", "eslint", "bin", "eslint.js")];
	const stored = fs.existsSync(store)
		? fs
				.readdirSync(store)
				.filter((entry) => entry.startsWith("eslint@9.39.5"))
				.sort()
				.reverse()
				.map((entry) => path.join(store, entry, "node_modules", "eslint", "bin", "eslint.js"))
		: [];
	const found = [...linked, ...stored].find((file) => fs.existsSync(file));
	if (!found) throw new Error(`no eslint under ${store}`);

	return found;
};

const ESLINT = findEslint();

// The repo's own scan scope, read out of the array this project's ESLint config
// exports (`module.exports.ignores`) — the same single home `scripts/fa.mjs` reads.
// Used only for a stand whose root IS this repository: an app stand is somebody
// else's tree and gets the generic list alone.
const repoScope = () => {
	try {
		const scope = createRequire(import.meta.url)(path.join(MD, "eslint.config.cjs")).ignores;

		return Array.isArray(scope) ? scope : [];
	} catch {
		return [];
	}
};
const REPO_SCOPE = repoScope();

const ignoreGlobsOf = (stand) => {
	const extra = path.resolve(rootOf(stand)) === path.resolve(MD) ? REPO_SCOPE : [];

	return [...new Set([...DEFAULT_IGNORE, ...extra])];
};

// ── one measured process ─────────────────────────────────────────────────────

// `/usr/bin/time -v` runs the child and reports peak RSS on its stderr; both streams
// go to the stand's log file, so a 20 000-file run cannot fill the parent's memory.
// Node gets the heap the ladder was asked for, the same for every step.
const run = (stand, label, command, extraEnv = {}) => {
	const logDir = path.join(outOf(stand), "logs");
	fs.mkdirSync(logDir, { recursive: true });
	const slug = label.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
	const logFile = path.join(logDir, `${slug}.log`);
	const fd = fs.openSync(logFile, "w");
	const stampBefore = distStamp();
	const started = Date.now();
	const child = spawnSync("/usr/bin/time", ["-v", ...command], {
		cwd: rootOf(stand),
		env: { ...process.env, NODE_OPTIONS: `--max-old-space-size=${HEAP}`, ...extraEnv },
		stdio: ["ignore", fd, fd],
	});
	fs.closeSync(fd);

	const stampAfter = distStamp();
	const record = {
		label,
		command: command.join(" "),
		rc: child.status,
		signal: child.signal ?? null,
		sec: +((Date.now() - started) / 1000).toFixed(1),
		rssMb: 0,
		oom: false,
		tail: "",
		log: path.relative(MD, logFile),
		// The builds the rule fingerprints cover. A change between two steps means the
		// second one ran against other code, and a warm index is stale through no
		// fault of its own.
		dist: stampBefore === stampAfter ? stampBefore : `${stampBefore}→${stampAfter}`,
	};
	Object.assign(record, measurementsOf(logFile));
	const rc = record.signal ? `SIG${record.signal}` : String(record.rc);
	say(stand, `${label}: rc=${rc} ${record.sec}s ${record.rssMb}MB${record.oom ? " OOM" : ""}${record.rc === 0 ? "" : ` | ${record.tail}`}`);

	return record;
};

// The two facts `/usr/bin/time -v` owns, plus the child's own last words. Read from
// the file's tail: the log of a big run is hundreds of MB and only its end matters.
const measurementsOf = (logFile) => {
	const size = fs.statSync(logFile).size;
	const from = Math.max(0, size - 64 * 1024);
	const tail = readRange(logFile, from, size - from);
	const rss = Number((tail.match(/Maximum resident set size \(kbytes\):\s*(\d+)/) ?? [])[1] ?? 0);
	// Everything `/usr/bin/time -v` prints starts at that heading; the child's own
	// output (what a failure needs to quote) is what precedes it.
	const cut = tail.lastIndexOf("Command being timed:");
	const output = cut === -1 ? tail : tail.slice(0, cut);
	const lines = output
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

	return {
		rssMb: +(rss / 1024).toFixed(0),
		oom: /heap out of memory|FATAL ERROR|Reached heap limit/i.test(tail),
		tail: lines.slice(-3).join(" | ").slice(0, 400),
	};
};

const readRange = (file, at, length) => {
	const fd = fs.openSync(file, "r");
	const buffer = Buffer.alloc(Math.max(0, length));
	fs.readSync(fd, buffer, 0, buffer.length, at);
	fs.closeSync(fd);

	return buffer.toString("utf8");
};

const say = (stand, message) => console.log(`[${stand.name}] ${message}`);

// ── the stand's ESLint config, generated ─────────────────────────────────────

// One flat ESM config per stand, in the stand's own folder. The two seams are called
// the way the docs call them: `products.configure()` for the three uniqueness rules,
// `fa.configs.with()` for the architecture rule, both pointed at the stand's index
// and (optionally) at the overview pages.
const writeConfig = (stand, pages) => {
	const dir = outOf(stand);
	fs.mkdirSync(path.join(dir, "catalog"), { recursive: true });
	const config = [
		"// GENERATED by scripts/bench/ladder.mjs — the stand's flat ESLint config.",
		"// The rules are the workspace builds in packages/*/dist, wired through the two",
		"// public seams, so this is the wiring a consumer gets — not a local shortcut.",
		'import { createRequire } from "node:module";',
		"",
		"const require = createRequire(import.meta.url);",
		`const MD = ${JSON.stringify(MD)};`,
		'const products = require(MD + "/packages/config/eslint/products.js");',
		`const fa = require(${JSON.stringify(FA_PLUGIN)});`,
		"",
		`const indexPath = ${JSON.stringify(indexFileOf(stand))};`,
		`const faIndexPath = ${JSON.stringify(faIndexFileOf(stand))};`,
		"",
		"// `indexPath` goes through the per-tool options: `products.js` forwards `root`,",
		"// `exportPath` and `overviewPath` itself, but a top-level `indexPath` key is not",
		"// read at all — the rule option is assembled from `*Options` plus those three.",
		"const productsBlocks = products.configure({",
		`\troot: ${JSON.stringify(rootOf(stand))},`,
		`\tutilsFolder: ${JSON.stringify(stand.canon.utils)},`,
		`\tcomponentsFolder: ${JSON.stringify(stand.canon.components)},`,
		`\tentitiesRoots: ${JSON.stringify(stand.canon.entities)},`,
		"\tutilsOptions: { indexPath, warmIndex: false },",
		"\tentitiesOptions: { indexPath, warmIndex: false },",
		"\tcomponentsOptions: { indexPath, warmIndex: false },",
		`\texportDir: ${JSON.stringify(path.join(dir, "catalog"))},`,
		`\toverview: ${pages ? JSON.stringify(pages) : "false"},`,
		"});",
		"",
		"const architectureBlocks = fa.configs.with({",
		`\tconfig: ${JSON.stringify(ARCHITECTURE)},`,
		"\tindexPath: faIndexPath,",
		`\toverview: ${pages ? JSON.stringify(path.join(pages, "fa-overview.html")) : "false"},`,
		"\twarmIndex: false,",
		`\tignores: ${JSON.stringify(ignoreGlobsOf(stand))},`,
		"});",
		"",
		"export default [...productsBlocks, ...architectureBlocks];",
		"",
	].join("\n");
	const file = path.join(dir, "eslint.config.mjs");
	fs.writeFileSync(file, config);

	return file;
};

// Mode B's sibling config: the stand's config, then one global block that turns the
// other three rules off. A rule set to "off" needs no plugin, so this stays additive.
const writeOffConfig = (stand, tool) => {
	const others = Object.keys(RULE).filter((key) => key !== tool);
	const off = Object.fromEntries(others.map((key) => [RULE[key], "off"]));
	const file = path.join(outOf(stand), `eslint.off-${tool}.mjs`);
	fs.writeFileSync(
		file,
		`// GENERATED by scripts/bench/ladder.mjs — "${tool}" alone, the others off.\nimport base from "./eslint.config.mjs";\n\nexport default [...base, { rules: ${JSON.stringify(off)} }];\n`,
	);

	return file;
};

// ── the steps ────────────────────────────────────────────────────────────────

// The index is ONE file per stand; deleting the folder that holds it also drops its
// `.toc.json`, so "cold" means cold for every section.
const clearIndex = (stand) => fs.rmSync(path.join(outOf(stand), "index"), { recursive: true, force: true });

const indexStep = (stand, tool, note = "") => {
	const index = tool === "fa" ? faIndexFileOf(stand) : indexFileOf(stand);
	const dirs = dirsOf(stand);
	const common = ["--index-only", "--no-config", "--repo-root", ".", "--index", index];
	const command = (bin, flags) => [process.execPath, TOOL_BIN[bin], ...flags];
	const label = `index ${tool}${note}`;
	if (tool === "uu") return run(stand, label, command("uu", [...common, "--roots", stand.canon.utils.join(":"), "--app-roots", dirs.join(":")]));
	if (tool === "cu") return run(stand, label, command("cu", [...common, "--roots", stand.canon.components.join(":"), "--app-roots", dirs.join(":")]));
	if (tool === "eu") return run(stand, label, command("eu", [...common, "--roots", stand.canon.entities.join(":")]));
	// The architecture CLI has no `--index-only`: one run indexes AND reports, which is
	// what the rule's own `indexPath` consumes afterwards.
	//
	// ABSOLUTE `--files` entries, not `src`: a relative entry is accepted without a word
	// and scans NOTHING (measured on this stand: `--files src` → 0 findings, no index
	// section, and the rule stays cold; `--files <abs>/src` → 220 findings, 75 records).
	const files = dirs.flatMap((dir) => ["--files", path.join(rootOf(stand), dir)]);
	const ignores = ignoreGlobsOf(stand).flatMap((glob) => ["--ignore", glob]);

	return run(stand, label, [process.execPath, TOOL_BIN.fa, "--config", ARCHITECTURE, "--index", index, "--out", path.join(outOf(stand), "fa.md"), ...ignores, ...files]);
};

const eslintStep = (stand, variant, pages) => {
	const config = variant === "all" ? path.join(outOf(stand), "eslint.config.mjs") : writeOffConfig(stand, variant);
	const report = path.join(outOf(stand), `eslint-${variant}.json`);
	const targets = dirsOf(stand).map((dir) => path.resolve(rootOf(stand), dir));

	return run(stand, `eslint ${variant}`, [process.execPath, ESLINT, "--config", config, "--format", "json", "--output-file", report, ...targets], {
		LINT_OVERVIEW: pages ? "1" : "0",
	});
};

// ── the golden of one run ────────────────────────────────────────────────────

const sha = (text) => crypto.createHash("sha1").update(text).digest("hex").slice(0, 12);
const relPosix = (root, file) => path.relative(root, file).split(path.sep).join("/");

// What the run FOUND, rule by rule and independent of order: `rel path:line:hash of
// the message`. Two runs that found the same duplicates on the same lines match, and
// a run that found them in another order also matches.
const goldenOf = (stand, variant) => {
	const file = path.join(outOf(stand), `eslint-${variant}.json`);
	if (!fs.existsSync(file)) return null;
	const results = JSON.parse(fs.readFileSync(file, "utf8"));
	const root = rootOf(stand);
	const items = {};
	let parseErrors = 0;
	for (const result of results) {
		if (result.fatal) parseErrors += 1;
		for (const message of result.messages ?? []) {
			const id = message.ruleId;
			if (!id || !id.startsWith("md-code")) continue;
			(items[id] ??= []).push(`${relPosix(root, result.filePath)}:${message.line}:${sha(message.message)}`);
		}
	}
	for (const key of Object.keys(items)) items[key].sort();

	return {
		counts: Object.fromEntries(Object.entries(items).map(([key, list]) => [key, list.length])),
		items,
		parseErrors,
	};
};

const sameList = (left, right) =>
	Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((value, at) => value === right[at]);

// Rule by rule: how many findings in A, B and C, and whether the three lists are the
// same. `null` in a slot means the mode did not run.
// `null` means the lint run is not there at all; `[]` means it ran and found nothing.
// The difference is the whole point of the comparison, so it is kept.
const listIn = (golden, rule) => (golden ? (golden.items?.[rule] ?? []) : null);

const compareGoldens = (report) => {
	const compare = {};
	for (const [tool, rule] of Object.entries(RULE)) {
		const a = listIn(report.golden.A, rule);
		const b = listIn(report.golden.B?.[tool], rule);
		const c = listIn(report.golden.C, rule);
		const present = [a, b, c].filter(Boolean);
		compare[tool] = {
			rule,
			A: a ? a.length : null,
			B: b ? b.length : null,
			C: c ? c.length : null,
			AB: a && b ? sameList(a, b) : null,
			AC: a && c ? sameList(a, c) : null,
			BC: b && c ? sameList(b, c) : null,
			allEqual: present.length > 1 ? present.every((value) => sameList(present[0], value)) : null,
		};
	}

	return compare;
};

// ── the synthetic corpus ─────────────────────────────────────────────────────

const CORPUS_EXTENSIONS = /\.(ts|tsx)$/;
const CORPUS_SKIP = /(^|\/)(node_modules|dist|out|build|\.next|coverage|tests|__tests__)\//;
const CORPUS_NAME_SKIP = /\.(test|spec)\.[cm]?[jt]sx?$|\.d\.ts$/;

const walkSources = (dir, into = []) => {
	if (!fs.existsSync(dir)) return into;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const file = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (CORPUS_SKIP.test(`${file}/`)) continue;
			walkSources(file, into);
		} else if (entry.isFile() && CORPUS_EXTENSIONS.test(entry.name) && !CORPUS_NAME_SKIP.test(entry.name)) into.push(file);
	}

	return into;
};

// The pool the corpus is copied from. The brief names `apps/md-prettify/packages/*/src`;
// that folder does not exist in this tree (the app keeps its sources next to the
// package manifests), so the list falls through to the app's own directories — the
// first non-empty one wins and the choice is written into the corpus marker.
const corpusPool = () => {
	const app = path.join(MD, "apps/md-prettify");
	const named = fs.existsSync(path.join(app, "packages"))
		? fs
				.readdirSync(path.join(app, "packages"))
				.map((entry) => path.join(app, "packages", entry, "src"))
				.filter((dir) => fs.existsSync(dir))
		: [];
	const roots = [...named, ...["apps"].map((entry) => path.join(app, entry)).filter((dir) => fs.existsSync(dir)), app];
	for (const root of roots) {
		const files = walkSources(root);
		if (files.length) return { root, files };
	}

	return { root: app, files: [] };
};

// `reports/bench/corpus-<n>/pkg<k>/<the source's own path>`: rounds of the whole pool
// until the stand's file count is reached. The `.done` marker is the record of what
// was generated, so a second ladder run does not copy 20 000 files again.
const ensureCorpus = (stand) => {
	const dir = rootOf(stand);
	const marker = path.join(dir, ".done");
	const recorded = fs.existsSync(marker) ? readMarker(marker) : null;
	if (recorded && recorded.files === stand.corpus) return recorded;

	fs.rmSync(dir, { recursive: true, force: true });
	fs.mkdirSync(dir, { recursive: true });
	const pool = corpusPool();
	if (!pool.files.length) throw new Error(`no .ts/.tsx sources to build the corpus from (looked in apps/md-prettify)`);
	let copied = 0;
	for (let round = 0; copied < stand.corpus; round += 1) {
		for (const file of pool.files) {
			if (copied >= stand.corpus) break;
			const target = path.join(dir, `pkg${round}`, path.relative(MD, file));
			fs.mkdirSync(path.dirname(target), { recursive: true });
			fs.copyFileSync(file, target);
			copied += 1;
		}
	}
	const info = { files: copied, pool: pool.files.length, source: path.relative(MD, pool.root), generatedAt: new Date().toISOString() };
	fs.writeFileSync(marker, JSON.stringify(info, null, 1));
	say(stand, `corpus ${copied} file(s) from ${info.pool} source(s) in ${info.source}`);

	return info;
};

const readMarker = (file) => {
	try {
		return JSON.parse(fs.readFileSync(file, "utf8"));
	} catch {
		return {};
	}
};

// ── one stand ────────────────────────────────────────────────────────────────

const runStand = (stand) => {
	say(stand, `=== root ${stand.root}, dirs ${stand.dirs.join(",")}, heap ${HEAP} MB, modes ${MODES.join(",")}`);
	fs.mkdirSync(path.join(outOf(stand), "catalog"), { recursive: true });
	const corpus = stand.corpus ? ensureCorpus(stand) : null;
	const pages = PAGES ? path.join(outOf(stand), "pages") : false;
	if (pages) fs.mkdirSync(pages, { recursive: true });
	writeConfig(stand, pages);

	const report = {
		stand: stand.name,
		root: stand.root,
		dirs: stand.dirs,
		canon: stand.canon,
		heapMb: Number(HEAP),
		eslint: path.relative(MD, ESLINT),
		pages: pages || null,
		corpus,
		// Where the four rules read their facts from. `shared` is true only when fa's
		// root (the folder holding `architecture.yaml`) IS the stand root.
		index: {
			shared: false,
			stand: path.relative(MD, indexFileOf(stand)),
			fa: path.relative(MD, faIndexFileOf(stand)),
		},
		// The builds this stand was measured with. `packages/*/dist` is the code every
		// rule and every CLI here loads, and its content is part of the fingerprint that
		// decides whether a warm index is warm — so it is a number of the report.
		dist: distStamp(),
		generatedAt: new Date().toISOString(),
		modes: {},
		golden: {},
		compare: {},
	};

	for (const mode of MODES) {
		const runs = [];
		report.modes[mode] = { runs };
		if (mode === "A") {
			clearIndex(stand);
			for (const tool of TOOLS) runs.push(indexStep(stand, tool));
			if (WANT_ALL) runs.push(eslintStep(stand, "all", pages));
			report.golden.A = goldenOf(stand, "all");
		} else if (mode === "B") {
			report.golden.B = {};
			for (const tool of TOOLS) {
				clearIndex(stand);
				runs.push(indexStep(stand, tool));
				runs.push(eslintStep(stand, tool, pages));
				report.golden.B[tool] = goldenOf(stand, tool);
			}
		} else {
			// C is the warm run: whatever index the previous mode left is the one the
			// four rules read. With no index at all there is nothing warm to measure, so
			// it is built first and the bootstrap is in the table.
			if (!fs.existsSync(indexFileOf(stand)))
				for (const tool of TOOLS) runs.push(indexStep(stand, tool, " (C bootstrap)"));
			if (WANT_ALL) runs.push(eslintStep(stand, "all", pages));
			report.golden.C = goldenOf(stand, "all");
		}
	}

	report.compare = compareGoldens(report);
	// A step that saw the builds change under it: the ladder cannot hold a workspace
	// still, but it can say that it moved.
	report.distChanges = Object.values(report.modes)
		.flatMap((mode) => mode.runs)
		.filter((run) => run.dist.includes("→")).length;
	report.findings = report.golden.A?.counts ?? report.golden.C?.counts ?? {};
	fs.writeFileSync(path.join(outOf(stand), "summary.json"), JSON.stringify(report, null, 1));
	say(stand, `golden: ${Object.entries(report.compare).map(([tool, seen]) => `${tool} A=${seen.A} B=${seen.B} C=${seen.C}`).join(" · ")}`);
	writeLadder();
};

// ── the table ────────────────────────────────────────────────────────────────

const findingsCell = (golden) => {
	if (!golden) return "—";
	const counts = golden.counts ?? {};

	return Object.entries(RULE)
		.map(([tool, rule]) => `${tool} ${counts[rule] ?? 0}`)
		.join(" · ");
};

const goldenCell = (report) => {
	const parts = Object.entries(report.compare ?? {}).map(([tool, seen]) => {
		const mark = seen.allEqual === true ? "✔" : seen.allEqual === false ? "✘" : "–";
		const numbers = [seen.A, seen.B, seen.C].map((count) => (count === null ? "·" : count)).join("=");

		return `${tool} ${mark} ${numbers}`;
	});

	return parts.length ? parts.join(" · ") : "—";
};

const rcCell = (run) => (run.signal ? `SIG${run.signal}` : String(run.rc));

// The table is REGENERATED from every `summary.json` on disk, so the file always says
// what the last run of each stand measured and never collects two generations of rows.
const writeLadder = () => {
	const rows = [];
	const overview = [];
	for (const stand of STANDS) {
		const file = path.join(outOf(stand), "summary.json");
		if (!fs.existsSync(file)) continue;
		const report = JSON.parse(fs.readFileSync(file, "utf8"));
		const notes = [];
		if (report.corpus) notes.push(`corpus ${report.corpus.files} from ${report.corpus.source}`);
		if (report.pages) notes.push("pages");
		if (report.index && !report.index.shared) notes.push("fa has its own index");
		notes.push(`dist \`${report.dist}\``);
		if (report.distChanges) notes.push(`**builds changed under ${report.distChanges} step(s)**`);
		overview.push(`| ${report.stand} | \`${report.root}\` | ${report.dirs.join(", ")} | ${report.heapMb} | ${notes.join(" · ") || "—"} |`);
		for (const [mode, measured] of Object.entries(report.modes ?? {})) {
			for (const step of measured.runs ?? []) {
				const golden = step.label === "eslint all" ? goldenCell(report) : "—";
				const findings = step.label.startsWith("eslint")
					? findingsCell(step.label === "eslint all" ? report.golden?.[mode] : report.golden.B?.[step.label.replace("eslint ", "")])
					: "—";
				rows.push(
					`| ${report.stand} | ${mode} | ${step.label} | ${rcCell(step)} | ${step.sec} | ${step.rssMb} | ${step.oom ? "yes" : ""} | ${findings} | ${golden} |`,
				);
			}
		}
	}
	const text = [
		"# The stand ladder — BENCH-1 (stage B0)",
		"",
		"GENERATED by `node scripts/bench/ladder.mjs` — regenerated from `reports/bench/<stand>/summary.json`",
		"on every run, never edited by hand. One row is ONE measured process (`/usr/bin/time -v` around it,",
		"`NODE_OPTIONS=--max-old-space-size=<heap>`), its peak RSS in MB and its wall time in seconds.",
		"",
		"| stand | mode | step | rc | s | RSS MB | OOM | findings | golden A=B=C |",
		"| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
		...rows,
		"",
		"## Stands",
		"",
		"| stand | root | linted dirs | heap MB | notes |",
		"| --- | --- | --- | --- | --- |",
		...overview,
		"",
		"## What the modes mean",
		"",
		"- **A** — the index is removed, the four CLIs build it, then ONE ESLint run with all four rules.",
		"- **B** — the index is removed before EACH tool: that tool's CLI indexes alone, its rule runs alone",
		"  (the other three switched off in a generated sibling config). Per-tool cost, cold.",
		"- **C** — the four rules on the index as it stands (warm after A; after B it is the last tool's).",
		"- **golden** — per rule, the sorted `rel path:line:hash(message)` list out of the ESLint JSON.",
		"  `✔` means every measured mode produced the SAME list; the numbers are the finding counts `A=B=C`.",
		"",
		"## Caveats",
		"",
		"- A run that fails does not stop the ladder: its `rc` (or `SIG…`) is in the table and the child's",
		"  last output lines are quoted in `<stand>/logs/<step>.log`.",
		"- `--modes A,B,C` runs C on the index the last B tool left. C is warmest straight after A (`--modes A,C`).",
		"- **fa owns an index file of its own (`index/fa-file-index.jsonl`), the three uniqueness rules share",
		"  `index/file-index.jsonl`.** Sharing all four was tried first and measured dead: `follow-architecture`",
		"  roots itself on the folder that holds `architecture.yaml` (packages/follow-architecture/main.ts",
		"  `repoOf`, and `findRepoRoot` on the rule side), so on `apps/*` stands its root is `MD` while the",
		"  three uniqueness rules are rooted on the stand; and even on `S1`/`S2`, where both roots are `MD`,",
		"  fa's run leaves the file with only `fa`/`fa-peers`/`fa-usage`/`fa-out` values (S1-atoms mode A:",
		"  1068 records, 135 MB, three rules reporting 70/70/70 `uniqueness index is not built` in the same",
		"  run). The same fa invocation into its own file leaves the three sections intact.",
		"- The corpus is copied from `apps/md-prettify`; the brief's `packages/*/src` does not exist in this tree.",
		"- `warmIndex: false` is set on all four rules: a cold rule otherwise spawns `scripts/index-warm.mjs`",
		"  for the workspace in the background, and a benchmark must not race its own subject for the CPU.",
		"- `dist` is the content hash of `packages/*/dist`, the code every rule and CLI here loads. It is part",
		"  of the fingerprint that decides whether an index is warm, so a rebuild between two steps makes the",
		"  second one cold for reasons that have nothing to do with the index.",
		"",
	].join("\n");
	fs.writeFileSync(path.join(OUT, "LADDER.md"), text);
};

// ── main ─────────────────────────────────────────────────────────────────────

// `node scripts/bench/ladder.mjs refresh` re-prints the table from the summaries on
// disk without measuring anything: the table's prose must be able to follow the code
// that generates it without re-running an hour of lints.
if (words[0] === "refresh") {
	writeLadder();
	say({ name: "bench" }, `refreshed ${path.relative(MD, path.join(OUT, "LADDER.md"))}`);
	process.exit(0);
}

const STANDS_TO_RUN = words[0] === "all" ? STANDS : resolveStand(words[0]);
say({ name: "bench" }, `${STANDS_TO_RUN.map((stand) => stand.name).join(", ")} · modes ${MODES.join(",")} · ${os.platform()} node ${process.versions.node}`);
for (const stand of STANDS_TO_RUN) runStand(stand);
writeLadder();
say({ name: "bench" }, `done: ${path.relative(MD, path.join(OUT, "LADDER.md"))}`);
