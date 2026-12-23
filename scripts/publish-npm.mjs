#!/usr/bin/env node
// Interactive npm publisher for the @md-code packages under packages/.
//
//   node scripts/publish-npm.mjs        (or: pnpm publish:npm)
//
// Shows every publishable package (all non-private @md-code/* manifests) as a
// checkbox list. Navigate with ↑/↓, toggle with Space, accept with Enter,
// abort with q / Esc / Ctrl+C. For each selected package it:
//   1. confirms the package is built (runs `npm run build` if there is one),
//   2. verifies the packed manifest has no workspace: protocol left,
//   3. runs `npm publish --access public` from the package directory.
// `npm publish` itself opens the npm authentication URL in the browser and
// waits for the one-time password — the flow is the same as publishing by hand.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGES_DIR = join(ROOT, "packages");

// ── discover ──────────────────────────────────────────────────────────────────

const packages = [];
for (const dir of readdirSync(PACKAGES_DIR, { withFileTypes: true })) {
	if (!dir.isDirectory()) continue;
	const manifestPath = join(PACKAGES_DIR, dir.name, "package.json");
	if (!existsSync(manifestPath)) continue;
	let manifest;
	try {
		manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
	} catch {
		continue;
	}
	if (manifest.private === true) continue;
	if (typeof manifest.name !== "string" || !manifest.name.startsWith("@md-code/")) continue;
	packages.push({
		id: manifest.name,
		dir: join(PACKAGES_DIR, dir.name),
		relative: `packages/${dir.name}`,
		version: manifest.version ?? "0.0.0",
		scripts: manifest.scripts ?? {},
	});
}
packages.sort((a, b) => a.id.localeCompare(b.id));

if (packages.length === 0) {
	console.error("No publishable @md-code/* packages found under packages/.");
	process.exit(1);
}

// ── tiny raw-mode checkbox ─────────────────────────────────────────────────────

const ESC = "\x1b[";
const CLEAR_LINE = "\r\x1b[2K";
const HIDE_CURSOR = `${ESC}?25l`;
const SHOW_CURSOR = `${ESC}?25h`;

const paint = (text, code) => `${code}${text}\x1b[0m`;
const dim = (text) => paint(text, `${ESC}2m`);
const cyan = (text) => paint(text, `${ESC}36m`);
const green = (text) => paint(text, `${ESC}32m`);
const bold = (text) => paint(text, `${ESC}1m`);

const render = (items, cursor, selected) => {
	const lines = [];
	lines.push(bold("Select packages to publish to npm"));
	lines.push(dim("↑/↓ move · Space toggle · a toggle all · Enter publish · q quit"));
	lines.push("");
	for (let i = 0; i < items.length; i += 1) {
		const item = items[i];
		const mark = selected.has(item.id) ? green("[x]") : dim("[ ]");
		const pointer = i === cursor ? cyan("❯") : " ";
		const version = dim(`@${item.version}`);
		lines.push(`${CLEAR_LINE}${pointer} ${mark} ${item.id} ${version}`);
	}
	lines.push("");
	lines.push(dim(`${selected.size} selected`));

	if (process.stdout.isTTY) {
		// Move to the top-left of the previously painted block, then rewrite.
		process.stdout.write(`${ESC}${render.previousLines}A`);
		process.stdout.write(lines.join("\n"));
		process.stdout.write(`\n${ESC}0J`);
		render.previousLines = lines.length;
	}
};

render.previousLines = 0;

const readKey = () =>
	new Promise((resolveKey) => {
		const onData = (chunk) => {
			process.stdin.off("data", onData);
			resolveKey(String(chunk));
		};
		process.stdin.on("data", onData);
	});

const promptSelection = async () => {
	if (!process.stdin.isTTY || !process.stdout.isTTY) {
		console.error("publish-npm needs an interactive terminal (stdin/stdout must be a TTY).");
		process.exit(1);
	}
	process.stdin.setRawMode(true);
	process.stdin.resume();
	process.stdout.write(HIDE_CURSOR);

	let cursor = 0;
	const selected = new Set();
	let done = null;
	try {
		render(packages, cursor, selected);
		for (;;) {
			const key = await readKey();
			if (key === "\x03" || key === "q" || key === "\x1b") {
				done = { cancelled: true };
				break;
			}
			if (key === "\r" || key === "\n") {
				done = { selected: packages.filter((p) => selected.has(p.id)) };
				break;
			}
			if (key === "a" || key === "A") {
				if (selected.size === packages.length) selected.clear();
				else for (const p of packages) selected.add(p.id);
				render(packages, cursor, selected);
				continue;
			}
			if (key === `${ESC}[A` || key === "k") {
				cursor = (cursor - 1 + packages.length) % packages.length;
				render(packages, cursor, selected);
				continue;
			}
			if (key === `${ESC}[B` || key === "j") {
				cursor = (cursor + 1) % packages.length;
				render(packages, cursor, selected);
				continue;
			}
			if (key === " ") {
				const id = packages[cursor]?.id;
				if (id !== undefined) {
					if (selected.has(id)) selected.delete(id);
					else selected.add(id);
				}
				render(packages, cursor, selected);
			}
		}
	} finally {
		process.stdin.setRawMode(false);
		process.stdin.pause();
		process.stdout.write(SHOW_CURSOR);
		process.stdout.write(`\n`);
	}
	return done;
};

// ── publish ─────────────────────────────────────────────────────────────────────

const run = (command, args, cwd) => {
	const result = spawnSync(command, args, { cwd, stdio: "inherit", env: process.env });
	return result.status ?? 1;
};

const checkPackedManifest = (pkg) => {
	// npm pack --dry-run prints the manifest of the tarball; a `workspace:`
	// protocol in a published dependency is rejected by npm outside the monorepo.
	const result = spawnSync("npm", ["pack", "--json", "--dry-run"], { cwd: pkg.dir, encoding: "utf8" });
	if (result.status !== 0) return { ok: false, reason: (result.stderr || "").trim() || "npm pack failed" };
	let files = [];
	try {
		const parsed = JSON.parse(result.stdout);
		files = parsed[0]?.files?.map((f) => f.path) ?? [];
	} catch {
		// npm can prefix warnings to JSON; ignore parse errors and let publish decide.
	}
	return { ok: true, files };
};

const workspaceProtocolInDependencies = (pkg) => {
	const manifest = JSON.parse(readFileSync(join(pkg.dir, "package.json"), "utf8"));
	const bad = [];
	for (const group of ["dependencies", "peerDependencies", "optionalDependencies"]) {
		for (const [name, range] of Object.entries(manifest[group] ?? {})) {
			if (typeof range === "string" && range.startsWith("workspace:")) bad.push(`${group}.${name}=${range}`);
		}
	}
	return bad;
};

const main = async () => {
	const choice = await promptSelection();
	if (choice?.cancelled || choice?.selected?.length === 0) {
		console.log("Nothing published.");
		return;
	}

	console.log(`\nPublishing ${choice.selected.length} package(s):\n`);
	for (const pkg of choice.selected) {
		console.log(`── ${pkg.id}@${pkg.version} (${pkg.relative})`);

		const bad = workspaceProtocolInDependencies(pkg);
		if (bad.length > 0) {
			console.error(
				`  ✗ manifest still contains workspace: protocol in ${bad.join(", ")} — ` +
					`replace it with a real version range before publishing.`,
			);
			continue;
		}

		if (pkg.scripts.build) {
			console.log("  building…");
			const buildStatus = run("npm", ["run", "build"], pkg.dir);
			if (buildStatus !== 0) {
				console.error(`  ✗ build failed for ${pkg.id} (exit ${buildStatus}); skipped.`);
				continue;
			}
		}

		const packed = checkPackedManifest(pkg);
		if (!packed.ok) {
			console.error(`  ✗ dry-run pack failed: ${packed.reason}; skipped.`);
			continue;
		}

		const publishStatus = run("npm", ["publish", "--access", "public"], pkg.dir);
		if (publishStatus === 0) {
			console.log(green(`  ✓ published ${pkg.id}@${pkg.version}`));
		} else {
			console.error(`  ✗ publish failed for ${pkg.id} (exit ${publishStatus}).`);
		}
	}
};

await main();
