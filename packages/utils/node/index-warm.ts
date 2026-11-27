// One detached warm run per workspace, asked for from inside a rule.
//
// A rule that finds the shared index cold cannot build it in the process it runs in:
// that process is the editor's ESLint server, and the build is tens of seconds and
// gigabytes of RSS. So it asks for a warm run instead — a DETACHED child, which the
// server neither waits for nor takes down with it — and this module is the asking: a
// lock file so that four rules in one server, or two servers on one workspace, start
// one run and not four, and a log so the outcome is visible somewhere.
//
// NOTHING HERE KNOWS WHAT A TOOL IS. The caller names the script to run and the word
// its lock and its log lines carry; which tools that script warms, with which
// arguments, is the script's own business. That is what keeps this module free of the
// products' vocabulary (see the note in `index-cache.ts` on the generic axis).
//
// THE LOCK IS THE SCRIPT'S, NOT THIS MODULE'S. The check below avoids spawning a
// process just to have it exit, but the authoritative claim is `wx` on the same file
// by the script itself: two servers racing here both spawn, and exactly one of the
// two runs. A lock left behind by a killed run is recognised by its pid.

import * as fs from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";

const DEFAULT_LOCK_DIR = ".turbo/md-code";
const DEFAULT_LOG = "index-warm.log";
// A run older than this is not a run any more: the longest warm on the largest
// workspace measured here is a few minutes, and a lock that old is a corpse.
const LOCK_TTL_MS = 30 * 60 * 1000;

/** Why a warm request did or did not start a run. */
type WarmOutcome =
	// A detached child was started.
	| "started"
	// A live run already holds the lock (or this process already asked).
	| "skipped"
	// The script is not there: a consumer install has no `scripts/`, and a workspace
	// whose build never ran has no `dist`. Logged once, never thrown.
	| "missing"
	// The spawn itself failed (no permission, no space). Logged once, never thrown.
	| "failed";

type WarmRequest = {
	// The workspace to warm: the child's cwd, and what the lock is keyed on.
	root: string;
	// Absolute path of the script that performs the warm.
	script: string;
	// The caller's own word for itself, used in the lock name and in the log line.
	// Eight hex of the root keep two workspaces apart in one directory listing.
	label: string;
};

// One request per process per root: the rules ask on every keystroke of a cold
// workspace, and a spawn attempt per keystroke is worse than useless.
const asked = new Set<string>();

const short = (root: string): string => {
	let hash = 0;
	for (let i = 0; i < root.length; i += 1) hash = (hash * 31 + root.charCodeAt(i)) | 0;

	return (hash >>> 0).toString(16).padStart(8, "0").slice(-8);
};

const alive = (pid: number): boolean => {
	if (!Number.isInteger(pid) || pid <= 0) return false;
	try {
		process.kill(pid, 0);

		return true;
	} catch (error) {
		// EPERM: the process is there, it just belongs to somebody else.
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
};

const lockOf = (root: string, label: string): string =>
	path.join(root, DEFAULT_LOCK_DIR, `index-warm.${label}.${short(root)}.lock`);

const logOf = (root: string): string => path.join(root, DEFAULT_LOCK_DIR, DEFAULT_LOG);

// One line, appended, never thrown: this whole module is best effort by contract.
const note = (root: string, line: string): void => {
	try {
		const file = logOf(root);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
	} catch {
		// A workspace whose `.turbo` cannot be written says nothing about the lint in
		// front of it: the rule reports the cold index either way.
	}
};

// True when somebody else's run is alive and recent.
const held = (file: string): boolean => {
	let raw: string;
	try {
		raw = fs.readFileSync(file, "utf8");
	} catch {
		return false;
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return false;
	}
	if (typeof parsed !== "object" || parsed === null) return false;
	const { pid, startedAt } = parsed as { pid?: unknown; startedAt?: unknown };
	if (typeof pid !== "number" || typeof startedAt !== "number") return false;
	if (Date.now() - startedAt > LOCK_TTL_MS) return false;

	return alive(pid);
};

/**
 * Asks for a background warm of `root`, at most once per process per workspace.
 *
 * Returns what happened, but never throws: a rule that cannot start a warm still has a
 * cold index to report, and that is the caller's own job.
 */
const requestWarm = (args: WarmRequest): WarmOutcome => {
	const root = path.resolve(args.root);
	const key = `${root}\u0000${args.label}`;
	if (asked.has(key)) return "skipped";
	asked.add(key);

	if (!fs.existsSync(args.script)) {
		note(root, `${args.label}: no warm script at ${args.script} — nothing started`);

		return "missing";
	}
	const lock = lockOf(root, args.label);
	if (held(lock)) return "skipped";

	let fd: number;
	try {
		const file = logOf(root);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fd = fs.openSync(file, "a");
	} catch {
		return "failed";
	}
	try {
		const child = spawn(process.execPath, [args.script, "--root", root], {
			cwd: root,
			// Both streams into the log: a warm that fails has to say why somewhere the
			// reader of a cold lint can find it.
			stdio: ["ignore", fd, fd],
			// Own process group: closing the editor must not take the warm with it, and a
			// Ctrl-C in a terminal must not either.
			detached: true,
			env: process.env,
		});
		child.unref();
		note(root, `${args.label}: warm started (pid ${child.pid ?? "?"})`);

		return "started";
	} catch (error) {
		note(root, `${args.label}: warm could not start — ${error instanceof Error ? error.message : String(error)}`);

		return "failed";
	} finally {
		try {
			fs.closeSync(fd);
		} catch {
			// The child holds its own duplicate of the descriptor.
		}
	}
};

export { requestWarm };
export type { WarmOutcome, WarmRequest };
