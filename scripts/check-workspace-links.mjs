#!/usr/bin/env node
// Runs after `pnpm install`: every `@md-code/*` dependency of a workspace
// package must resolve to its workspace folder. A registry copy inside the
// monorepo means two versions of one tool in one process — the caret on a
// 0.0.x range is exact, so a version bump that outlives a range used to link
// the old release back in. Manifests say `workspace:^`; pnpm rewrites it into
// the real range at `pnpm pack` / `pnpm publish`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = path.join(root, "packages");

const packages = fs
	.readdirSync(packagesDir)
	.filter((name) => fs.existsSync(path.join(packagesDir, name, "package.json")));

const bad = [];
for (const name of packages) {
	const dir = path.join(packagesDir, name);
	const manifest = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
	const ranges = {
		...manifest.dependencies,
		...manifest.devDependencies,
		...manifest.peerDependencies,
	};
	for (const dep of Object.keys(ranges).filter((d) => d.startsWith("@md-code/"))) {
		let real;
		try {
			real = fs.realpathSync(path.join(dir, "node_modules", dep));
		} catch {
			bad.push(`${name}: ${dep} is not installed`);
			continue;
		}
		if (!real.startsWith(`${packagesDir}${path.sep}`)) {
			bad.push(
				`${name}: ${dep} (${ranges[dep]}) resolves to ${path.relative(root, real)} — a registry copy, not the workspace folder`,
			);
		}
	}
}

if (bad.length > 0) {
	console.error(
		[
			"[check-workspace-links] every @md-code dependency of a workspace package must be the workspace folder:",
			...bad.map((line) => `  ${line}`),
			"Run `pnpm install` after a version bump, or fix the range in the manifest.",
		].join("\n"),
	);
	process.exit(1);
}
