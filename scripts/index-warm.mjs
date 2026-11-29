#!/usr/bin/env node
// `pnpm index:warm` — the ONE warm run of the shared file index for a workspace.
//
// Why this exists: the four `md-code` rules read a file index that lives in
// `.turbo/md-code/file-index.jsonl`. When it is cold (deleted, or built before the
// last change of a tool's fingerprint) each rule would have to walk and parse the
// whole corpus inside the ESLint server — tens of seconds and gigabytes of RSS in
// the middle of an edit. So the rules refuse to do it, say so once, and ask for this
// script instead (see `packages/utils/node/index-warm.ts`). This is the script.
//
// WHAT IT RUNS, AND WITH WHICH ARGUMENTS: the arguments are the rule options of
// `packages/config/eslint/products.js` — the same file the editor loads — not a copy of the
// values. That is load-bearing: each tool stamps the index records it writes with a
// fingerprint (its version, its options, a hash of its own dist), and a warm run with
// different arguments writes facts the rule will not accept, leaving the workspace
// cold forever. Read from the products file, the two agree by construction.
//
// One run per workspace: the rule side checks the same lock file before spawning, and
// the authoritative claim is `wx` here. A lock older than the TTL, or whose pid is
// gone, is a corpse and is taken over.
//
// Every step is best effort. A missing `dist/` (a fresh checkout, a consumer install)
// is one line in the log, never a crash: this script must be safe to leave running in
// the background of an editor.
//
// Usage: node scripts/index-warm.mjs [--root <dir>] [--verbose]

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const LOCK_DIR = ".turbo/md-code";
const LOG_FILE = "index-warm.log";
// Same label and same hash as `index-warm.ts`: both sides must land on one lock file.
const LABEL = "workspace";
const TTL_MS = 30 * 60 * 1000;
// Mirrors `DEFAULT_INDEX_FILE` in `packages/utils/node/index-cache.ts`; the products
// options may override it, and then the override wins.
const DEFAULT_INDEX = ".turbo/md-code/file-index.jsonl";

const argv = process.argv.slice(2);
const valueOf = (flag) => {
	const at = argv.indexOf(flag);

	return at >= 0 && argv[at + 1] ? argv[at + 1] : null;
};
const VERBOSE = argv.includes("--verbose");
const ROOT = path.resolve(valueOf("--root") ?? process.cwd());
// The tool ships no repository scope (0.3.3+): the warm scans what the repository
// lints — the same `--ignore` list `scripts/fa.mjs` passes — or it walks build
// output and dies on the heap (`SIGABRT` after ~220 s).
const repositoryScope = () => {
	try {
		return createRequire(import.meta.url)("@md-code/config/eslint/scope.js").REPOSITORY_IGNORE;
	} catch {
		return [];
	}
};
const LOCK = path.join(ROOT, LOCK_DIR, `index-warm.${LABEL}.${short(ROOT)}.lock`);
const LOG = path.join(ROOT, LOCK_DIR, LOG_FILE);

// Byte-for-byte the `short()` of `index-warm.ts`; two implementations of one name is
// the price of a plain `.mjs` script, so they are pinned by a test there.
function short(root) {
	let hash = 0;
	for (let i = 0; i < root.length; i += 1) hash = (hash * 31 + root.charCodeAt(i)) | 0;

	return (hash >>> 0).toString(16).padStart(8, "0").slice(-8);
}

const log = (line) => {
	const text = `${new Date().toISOString()} ${line}\n`;
	try {
		fs.mkdirSync(path.dirname(LOG), { recursive: true });
		fs.appendFileSync(LOG, text);
	} catch {
		// A workspace whose `.turbo` cannot be written still gets the summary on stdout.
	}
	if (process.stdout.isTTY || VERBOSE) process.stdout.write(text);
};

const alive = (pid) => {
	if (!Number.isInteger(pid) || pid <= 0) return false;
	try {
		process.kill(pid, 0);

		return true;
	} catch (error) {
		return error?.code === "EPERM";
	}
};

// `wx` is the claim: two servers racing spawn two children, one of them wins here and
// the other exits having said so.
const claim = () => {
	fs.mkdirSync(path.dirname(LOCK), { recursive: true });
	for (let attempt = 0; attempt < 2; attempt += 1) {
		try {
			const fd = fs.openSync(LOCK, "wx");
			fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
			fs.closeSync(fd);

			return true;
		} catch (error) {
			if (error?.code !== "EEXIST") throw error;
			let holder = null;
			try {
				holder = JSON.parse(fs.readFileSync(LOCK, "utf8"));
			} catch {
				holder = null;
			}
			const dead =
				!holder ||
				typeof holder.pid !== "number" ||
				typeof holder.startedAt !== "number" ||
				Date.now() - holder.startedAt > TTL_MS ||
				!alive(holder.pid);
			if (!dead) {
				log(`${LABEL}: a warm run is already going (pid ${holder.pid}) — nothing started`);

				return false;
			}
			try {
				fs.unlinkSync(LOCK);
			} catch {
				// Somebody else took it over first; the next attempt sees their `wx`.
			}
		}
	}

	return false;
};

// The products file, as the editor loads it: cwd decides the catalogue directory
// (`packageName()`), so pin it before requiring.
process.chdir(ROOT);
process.env.LINT_PRODUCTS = "1";

const loadProducts = () => {
	const require = createRequire(path.join(ROOT, "package.json"));
	const file = path.join(ROOT, "packages", "config", "eslint", "products.js");

	return fs.existsSync(file) ? require(file) : null;
};

const optionsOf = (products, rule) => {
	if (!Array.isArray(products)) return null;
	for (const block of products) {
		const entry = block?.rules?.[rule];

		if (Array.isArray(entry)) return entry[1] ?? {};
	}

	return null;
};

const absolute = (value) => (typeof value === "string" && value.length > 0 ? path.resolve(ROOT, value) : null);

const run = (step) => {
	const main = path.join(ROOT, step.packageDir, step.entry ?? path.join("dist", "main.js"));
	if (!fs.existsSync(main)) {
		log(`${step.name}: no build at ${path.relative(ROOT, main)} — skipped`);

		return;
	}
	const started = Date.now();
	let fd;
	try {
		fd = fs.openSync(LOG, "a");
	} catch {
		fd = "ignore";
	}
	const child = spawnSync(process.execPath, [main, ...step.args], {
		cwd: ROOT,
		stdio: ["ignore", fd, fd],
		env: { ...process.env, LINT_PRODUCTS: "1" },
	});
	if (typeof fd === "number") {
		try {
			fs.closeSync(fd);
		} catch {
			// Nothing to do: the child already wrote.
		}
	}
	const seconds = ((Date.now() - started) / 1000).toFixed(1);
	const how = child.error ? `could not run (${child.error.message})` : `exit ${child.status ?? "signal " + child.signal}`;
	log(`${step.name}: ${how} in ${seconds}s`);
};

const main = () => {
	if (!claim()) return 0;
	try {
		const products = loadProducts();
		if (products === null) {
			log(`${LABEL}: no packages/config/eslint/products.js under ${ROOT} — nothing started`);

			return 0;
		}
		const utils = optionsOf(products, "md-code-utils/utils-uniqueness");
		const entities = optionsOf(products, "md-code-entities/entities-uniqueness");
		const components = optionsOf(products, "md-code-components/component-uniqueness");
		if (utils === null || entities === null || components === null) {
			log(`${LABEL}: the products file does not wire all three rules — nothing started`);

			return 0;
		}
		const index = absolute(utils.indexPath ?? DEFAULT_INDEX);
		const common = ["--index-only", "--no-config", "--repo-root", ".", "--index", index];
		// `exportPath` is absent when the products file is built with `exportDir: false`:
		// then the catalogue is the tool's own default and `--out` stays unsaid.
		const out = (options) => (typeof options.exportPath === "string" ? ["--out", options.exportPath] : []);
		const steps = [
			{
				name: "utils-uniqueness",
				packageDir: "packages/utils-uniqueness",
				args: [...common, "--roots", (utils.utilsFolder ?? []).join(":"), ...out(utils)],
			},
			{
				name: "component-uniqueness",
				packageDir: "packages/component-uniqueness",
				args: [...common, "--roots", (components.componentsFolder ?? []).join(":"), ...out(components)],
			},
			{
				name: "entities-uniqueness",
				packageDir: "packages/entities-uniqueness",
				args: [...common, "--roots", (entities.roots ?? []).join(":"), ...out(entities)],
			},
			{
				name: "follow-architecture",
				packageDir: "packages/follow-architecture",
				// Its own CLI shape: the architecture rule is not one of the three
				// products, it has no `--index-only`, and it writes a markdown report.
				// `dist/main.js` of that package is a library entry, NOT the CLI: the
				// bin is what walks the repo (a wrong entry exits 0 in half a second
				// and warms nothing).
				entry: path.join("dist", "bin", "follow-architecture.js"),
				args: [
					"--config",
					path.join(ROOT, "architecture.yaml"),
					"--index",
					index,
					...repositoryScope().flatMap((glob) => ["--ignore", glob]),
					"--out",
					path.join(ROOT, ".turbo/md-code/fa-warm.md"),
				],
			},
		];
		log(`${LABEL}: warm start (root ${ROOT})`);
		for (const step of steps) run(step);
		log(`${LABEL}: warm done`);

		return 0;
	} finally {
		try {
			fs.unlinkSync(LOCK);
		} catch {
			// Already gone, or never ours.
		}
	}
};

process.exitCode = main();
