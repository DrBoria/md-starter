// The README is the contract a consumer reads before installing: every flag the CLI
// accepts, every rule option the schema accepts, every command example and every
// `@md-code/*` subpath it names must exist. This test holds the README against the
// BUILT artifacts (`dist/`), which is exactly what a consumer loads.
//
// `parseArgs` is pure (it never exits and silently ignores unknown flags), so a command
// example is validated in two halves: every `--flag` token it uses must be a flag the
// CLI knows, and the parser must accept the whole line without throwing.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const pluginDir = path.resolve(__dirname, "..");
const readme = readFileSync(path.join(pluginDir, "README.md"), "utf8");
const binJs = path.join(pluginDir, "dist", "bin", "follow-architecture.js");

const plugin: any = require("../dist/config.js").plugin;
const { parseArgs } = require("../dist/args.js") as { parseArgs: (argv: string[]) => unknown };

const help = spawnSync(process.execPath, [binJs, "--help"], { cwd: pluginDir, encoding: "utf8" });
if (help.status !== 0) throw new Error(`--help failed: ${help.stderr || help.stdout}`);
const helpText = `${help.stdout}\n${help.stderr}`;

// `--index` must not be satisfied by `--indexPath`: match the whole word.
const mentions = (text: string, token: string): boolean =>
	new RegExp(`(?<![\\w-])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(text);

const helpFlags = [...new Set(helpText.match(/--[a-z0-9][a-z0-9-]*/g) ?? [])]
	.filter((flag) => flag !== "--help")
	.sort();

// `--cwd` and `-h` are parsed but absent from the one-line usage synopsis.
const knownFlags = [...new Set([...helpFlags, "--cwd"])].sort();

const optionKeys: string[] = Object.keys(plugin.rules["follow-architecture"].meta.schema[0].anyOf[1].properties).sort();

const bashBlocks = [...readme.matchAll(/```(?:bash|sh)\n([\s\S]*?)```/g)].map((match) => match[1]);

const commandLines = bashBlocks
	.flatMap((block) => block.split("\n"))
	// Trailing `# …` comments are prose, not arguments.
	.map((line) => line.replace(/\s+#.*$/, "").trim())
	.filter((line) => line.length > 0 && !line.startsWith("#"))
	// A synopsis (`… [flags]`, `… <path>`) is not an example you can run.
	.filter((line) => !/[\[<][a-z]/.test(line));

// `node dist/bin/follow-architecture.js …`, `node packages/<pkg>/dist/bin/… …`,
// `npx follow-architecture …`
const commandArgs = (line: string): string[] | null => {
	const tokens = line.split(/\s+/);
	if (tokens[0] === "npx" && tokens[1] === "follow-architecture") return tokens.slice(2);
	if (tokens[0] !== "node") return null;
	const scriptAt = tokens.findIndex((token) => token.endsWith(path.join("dist", "bin", "follow-architecture.js")));
	if (scriptAt < 0) return null;

	return tokens.slice(scriptAt + 1);
};

const commands = commandLines
	.map((line) => ({ line, args: commandArgs(line) }))
	.filter((entry): entry is { line: string; args: string[] } => entry.args !== null);

const packagesRoot = path.resolve(pluginDir, "..");
const manifests: any[] = readdirSync(packagesRoot)
	.map((dir) => path.join(packagesRoot, dir, "package.json"))
	.filter((file) => existsSync(file))
	.map((file) => JSON.parse(readFileSync(file, "utf8")));

const byName = new Map<string, any>(manifests.map((manifest) => [manifest.name, manifest]));

const subpaths = [
	...new Set(
		(readme.match(/@md-code\/[a-z0-9-]+(?:\/[a-z0-9][a-z0-9._-]*)*/g) ?? []).map((ref) =>
			ref.replace(/[.,;:]+$/, ""),
		),
	),
];

describe("README — CLI flags", () => {
	it("reads a non-empty flag list from --help", () => {
		expect(helpFlags.length).toBeGreaterThan(5);
		expect(helpFlags).toContain("--overview");
	});

	it.each(knownFlags)("documents %s", (flag) => {
		expect(mentions(readme, flag)).toBe(true);
	});
});

describe("README — rule options", () => {
	it("reads the option keys from the built rule schema", () => {
		expect(optionKeys.length).toBeGreaterThan(5);
		expect(optionKeys).toContain("exportPath");
	});

	it.each(optionKeys)("documents %s", (key) => {
		expect(mentions(readme, key)).toBe(true);
	});
});

describe("README — command examples", () => {
	it("has at least one runnable command", () => {
		expect(commands.length).toBeGreaterThan(2);
	});

	it.each(commands.map((entry) => [entry.line, entry.args] as const))("parses: %s", (line, args) => {
		// The parser is the authority here, not the usage synopsis: `--cwd` is parsed but
		// absent from it, and an unknown flag would be silently ignored rather than
		// rejected — hence the explicit membership check.
		for (const token of args) {
			if (!token.startsWith("--")) continue;
			expect(knownFlags, `${line}\nuses an unknown flag: ${token}`).toContain(token.split("=")[0]);
		}
		expect(() => parseArgs(args), line).not.toThrow();
	});
});

describe("README — @md-code/* subpaths", () => {
	it("names at least one workspace package", () => {
		expect(subpaths.length).toBeGreaterThan(0);
	});

	it.each(subpaths)("%s exists in its package exports", (ref) => {
		const [scope, name, ...rest] = ref.split("/");
		const packageName = `${scope}/${name}`;
		const manifest = byName.get(packageName);
		expect(manifest, `${packageName} is not a workspace package`).toBeTruthy();

		// A bare package name (prose, `npm i -D @md-code/x`) is not a subpath claim.
		if (rest.length === 0) return;

		const subpath = `./${rest.join("/")}`;
		const exportsField = manifest.exports;
		if (exportsField === undefined) {
			// No export map: the file itself is the contract.
			expect(existsSync(path.join(packagesRoot, name, rest.join("/")))).toBe(true);

			return;
		}
		const keys = typeof exportsField === "string" ? ["."] : Object.keys(exportsField);
		const resolved = keys.includes(subpath)
			? true
			: keys.includes("./*") && existsSync(path.join(packagesRoot, name, "dist", rest.join("/")));
		expect(keys.includes(subpath) || resolved, `${ref}: no "${subpath}" in ${packageName} exports`).toBe(true);
	});
});

// The Install table is the dependency contract of this package: it names a package and the
// field of THIS package.json that supplies it. Both directions must hold, so a manifest
// change (a new optional peer, a dropped dependency) cannot drift away from the README.
const ownManifest: any = JSON.parse(readFileSync(path.join(pluginDir, "package.json"), "utf8"));

const sectionBody = (title: string): string => {
	const heading = readme.search(new RegExp(`^## ${title}\\s*$`, "m"));
	if (heading < 0) return "";
	const rest = readme.slice(heading);
	const end = rest.indexOf("\n## ", 1);

	return end < 0 ? rest : rest.slice(0, end + 1);
};

const installSection = sectionBody("Install");

const isPackageName = (token: string): boolean =>
	/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/.test(token) &&
	!["dependencies", "peerDependencies", "devDependencies"].includes(token);

const installRows = installSection
	.split("\n")
	.filter((line) => line.startsWith("|") && !/^\|[\s:|-]+$/.test(line))
	.slice(1) // drop the column header
	.map((line) => line.split("|").map((cell) => cell.trim()));

describe("README — install table vs package.json", () => {
	it("names the same packages as the manifest, and in the same field", () => {
		expect(installRows.length).toBeGreaterThan(2);

		for (const [, packageCell, sourceCell] of installRows) {
			const field = /devdependencies/i.test(sourceCell)
				? "devDependencies"
				: /peer/i.test(sourceCell)
					? "peerDependencies"
					: "dependencies";
			const names = [...packageCell.matchAll(/`([^`]+)`/g)].map((match) => match[1]).filter(isPackageName);
			expect(names.length, `no package name in the row: ${packageCell}`).toBeGreaterThan(0);

			for (const name of names) {
				expect(
					ownManifest[field]?.[name],
					`${name} is documented as ${field} but package.json does not have it there`,
				).toBeTruthy();
				if (!/optional/i.test(sourceCell)) continue;
				expect(ownManifest.peerDependenciesMeta?.[name]?.optional, `${name} is documented as optional`).toBe(true);
			}
		}

		// The other direction: nothing a consumer installs may be invisible in the README.
		const runtime = [...Object.keys(ownManifest.dependencies ?? {}), ...Object.keys(ownManifest.peerDependencies ?? {})];
		for (const name of runtime) {
			expect(mentions(readme, name), `${name} is a runtime dependency but the README never mentions it`).toBe(true);
		}


		// follow-architecture keeps its UI-only peers in a sentence, not in a table row.
		const devSentence = installSection.split("\n").find((line) => /are `devDependencies`/.test(line)) ?? "";
		const devNames = [...devSentence.matchAll(/`([^`]+)`/g)].map((match) => match[1]).filter(isPackageName);
		expect(devNames.length, "the Install section does not name its devDependencies").toBeGreaterThan(0);
		for (const name of devNames) {
			expect(ownManifest.devDependencies?.[name], `${name} is documented as a devDependency`).toBeTruthy();
		}
		// And the Node floor the Install section advertises is the one package.json enforces.
		const nodeFloor = installSection.match(/Node\s+`(>=?[\d.]+)`/);
		expect(nodeFloor, "the Install section does not state the Node floor").toBeTruthy();
		expect(ownManifest.engines?.node).toBe(nodeFloor?.[1]);
	});
});
