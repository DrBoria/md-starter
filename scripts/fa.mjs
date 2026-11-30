#!/usr/bin/env node
// Runs the architecture scan with the repository's scan scope as `--ignore` flags.
//
// The scope is NOT stated here: it is the `ignores` list of the repository's own ESLint
// config, read through the one shared reader (`@md-code/utils/node/eslint-config`) — the
// same code the tools' CLIs use. One list, one home: a lint run and a scan run skip the
// same files by construction, and the file may be `eslint.config.{js,mjs,cjs}`.
//
// The architecture config file and the index come from the same place: the options of the
// `md-code/follow-architecture` rule in that config. Without a config the scan runs
// unscoped, on `architecture.yaml`, with no index — and says so on stderr.
//
// A spawn with an argv array, not a shell line: the globs contain `**` and `*`,
// which a shell would expand before the CLI ever saw them.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SELF = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const passthrough = process.argv.slice(2);

const readerFile = path.join(SELF, "packages", "utils", "dist", "node", "eslint-config.js");
const settingsOf = async () => {
	if (!fs.existsSync(readerFile)) return null;
	const reader = await import(pathToFileURL(readerFile).href);
	try {
		return await reader.readMdCodeSettings({ root: process.cwd() });
	} catch (error) {
		process.stderr.write(`fa: the ESLint config could not be read (${error?.message ?? error}) — the scan runs unscoped\n`);

		return null;
	}
};

const settings = await settingsOf();
if (settings !== null && settings.file === null) {
	process.stderr.write("fa: no eslint config found, using defaults\n");
}
const fa = settings?.tools?.fa ?? {};
// Two lists, both the config's: what ESLint skips globally, and what the rule itself was
// told to skip. The union is the scan scope.
const scope = [...(settings?.ignores ?? []), ...(Array.isArray(fa.ignores) ? fa.ignores : [])].filter(
	(glob, at, all) => typeof glob === "string" && all.indexOf(glob) === at,
);
// The tool is ours: a consumer repository has no `packages/follow-architecture/dist`, so the
// bin is looked up next to the scanned root first and in this checkout second.
const binOf = () => {
	for (const base of [process.cwd(), SELF]) {
		const bin = path.join(base, "packages", "follow-architecture", "dist", "bin", "follow-architecture.js");
		if (fs.existsSync(bin)) return bin;
	}

	return null;
};

const bin = binOf();
if (bin === null) {
	process.stderr.write("fa: no packages/follow-architecture build — nothing scanned\n");
	process.exit(0);
}
const config = typeof fa.config === "string" && fa.config.length > 0 ? fa.config : "architecture.yaml";
// The index the rules read, or `off`: a config that names none keeps the old behaviour of
// this script, a live scan that writes no records.
const index = typeof fa.indexPath === "string" && fa.indexPath.length > 0 ? fa.indexPath : "off";
const ignoreFlags = scope.flatMap((glob) => ["--ignore", glob]);
const run = spawnSync(process.execPath, [bin, "--config", config, "--index", index, ...ignoreFlags, ...passthrough], { stdio: "inherit" });
process.exit(run.status ?? 1);
