#!/usr/bin/env node
/**
 * Publication sanity check for every package we intend to publish.
 *
 * For each entry in `scripts/publishable-packages.mjs`:
 *   1. pack it into a tarball (pnpm pack, so `workspace:*` ranges are rewritten
 *      exactly like a real publish),
 *   2. run `publint` on the tarball  (package.json / exports correctness),
 *   3. run `@arethetypeswrong/cli` on the tarball (types resolution per module
 *      system: node10 / node16-CJS / node16-ESM / bundler),
 *   4. collect the result.
 *
 * Usage:
 *   node scripts/check-packages.mjs            # report, exit 0 (warnings ok)
 *   node scripts/check-packages.mjs --strict   # exit 1 on any publint/attw issue
 *   node scripts/check-packages.mjs --list     # print the package selection only
 *
 * Exit codes: 0 = ran and reported; 1 = a package could not be packed/checked,
 * or (--strict) at least one publint/attw finding.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  resolvePublishablePackages,
  excludedPackages,
} from "./publishable-packages.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARTIFACTS = path.join(ROOT, ".artifacts", "check-packages");
const STRICT = process.argv.includes("--strict");
const LIST_ONLY = process.argv.includes("--list");

/** Packages whose manifests are actually publishable (not private). */
const resolvedPackages = resolvePublishablePackages(ROOT);

const isWindows = process.platform === "win32";

/** pnpm version pinned by the repo root (`packageManager`), so `pack` matches CI. */
function pinnedPnpmVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const match = /^pnpm@(.+)$/.exec(pkg.packageManager ?? "");
  return match ? match[1] : null;
}

function run(command, args, cwd, options = {}) {
  return spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    shell: isWindows,
    env: { ...process.env, ...(options.env ?? {}) },
    timeout: options.timeout ?? 180_000,
  });
}

/** Packs `dir` with pnpm (falls back to npm) and returns the tarball path. */
function pack(dir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const pnpmVersion = pinnedPnpmVersion();
  const attempts = [];
  if (pnpmVersion) {
    attempts.push(["npx", ["-y", `pnpm@${pnpmVersion}`, "pack", "--pack-destination", destDir]]);
  }
  attempts.push(["npx", ["-y", "pnpm", "pack", "--pack-destination", destDir]]);
  attempts.push(["npm", ["pack", "--pack-destination", destDir]]);

  const failures = [];
  for (const [command, args] of attempts) {
    const result = run(command, args, path.join(ROOT, dir), {
      env: { npm_config_manage_package_manager_versions: "false" },
    });
    if (result.status === 0) {
      const candidates = fs
        .readdirSync(destDir)
        .filter((file) => file.endsWith(".tgz"))
        .map((file) => path.join(destDir, file));
      if (candidates.length > 0) {
        const newest = candidates.sort(
          (a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs,
        )[0];
        return { tarball: newest, command: `${command} ${args.join(" ")}` };
      }
    }
    failures.push(`${command} ${args.join(" ")} → ${(result.stderr || result.stdout || "").trim()}`);
  }
  throw new Error(`could not pack ${dir}:\n${failures.join("\n")}`);
}

/** Runs a locally installed CLI via npx (no network), returning status + output. */
function runLocalBin(bin, args, cwd) {
  const result = run("npx", ["--no-install", bin, ...args], cwd, { timeout: 240_000 });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  return { ok: result.status === 0, status: result.status, output };
}

/**
 * Module-system policy per package (see PUBLISHING.md).
 *
 * - The `@md/*` design-system packages are ESM-only by decision. `--profile
 *   esm-only` is attw's built-in mode for this: it checks node16-from-ESM and
 *   bundler resolution and deliberately omits node16-from-CJS, whose
 *   "Unexpected module syntax" is inherent (a CJS consumer cannot `require()`
 *   an ESM module). No ignore-rule hack is needed.
 * - The `@md-code/*` tools ship CommonJS (ESLint plugins / CLIs). They are
 *   checked with `--profile node16` (Node 10 is EOL, `engines` is >=18) and
 *   `--ignore-rules named-exports`: importing named exports from a CJS module
 *   from ESM is inherent to the CJS format and only removable by converting
 *   the tools to ESM (a separate, deliberate decision).
 *
 * All ESM-only packages now emit declarations with explicit `.js` relative
 * specifiers, so they resolve under node16 as well as bundler. The former
 * node16-only `internal-resolution-error` ignore has been removed — see
 * PUBLISHING.md.
 */
const ESM_ONLY = new Set([
  "@md/styles",
  "@md/components",
  "@md/sections",
  "@md/utils",
  "@md-code/code-diff",
]);
const CJS_TOOLS = new Set([
  "@md-code/follow-architecture",
  "@md-code/utils-uniqueness",
  "@md-code/entities-uniqueness",
  "@md-code/component-uniqueness",
]);

/** @returns {string[]} extra attw arguments for the package's module policy. */
function attwArgsFor(name) {
  if (ESM_ONLY.has(name)) {
    return ["--profile", "esm-only"];
  }
  if (CJS_TOOLS.has(name)) {
    return ["--profile", "node16", "--ignore-rules", "named-exports"];
  }
  return [];
}

/** Extracts the human-relevant lines from publint output. */
function publintFindings(output) {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^(Error|Warning|Suggestions?):|✗|⚠/.test(line))
    .slice(0, 6);
}

/** Extracts the problem call-outs from attw's table output. */
function attwFindings(output) {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^\s*$/.test(line))
    .slice(-12);
}

if (LIST_ONLY) {
  console.log("# Publishable packages\n");
  for (const { dir } of resolvedPackages) {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, dir, "package.json"), "utf8"));
    console.log(`- ${pkg.name}@${pkg.version}  (${dir})`);
  }
  console.log("\n# Deliberately not published\n");
  for (const entry of excludedPackages) {
    console.log(`- ${entry.name}  (${entry.dir}) — ${entry.reason}`);
  }
  process.exit(0);
}

fs.rmSync(ARTIFACTS, { recursive: true, force: true });
fs.mkdirSync(ARTIFACTS, { recursive: true });

/** @type {{name:string, version:string, dir:string, tarball:string, publint:any, attw:any}[]} */
const rows = [];
let hardFailure = false;

for (const { dir } of resolvedPackages) {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, dir, "package.json"), "utf8"));
  const safeName = pkg.name.replace(/[@/]/g, "-").replace(/^-/, "");
  const destDir = path.join(ARTIFACTS, safeName);
  process.stdout.write(`\n=== ${pkg.name}@${pkg.version} (${dir}) ===\n`);

  let tarball;
  try {
    const packed = pack(dir, destDir);
    tarball = packed.tarball;
    console.log(`packed via ${packed.command}\n  → ${path.relative(ROOT, tarball)}`);
  } catch (error) {
    hardFailure = true;
    console.error(String(error));
    rows.push({
      name: pkg.name,
      version: pkg.version,
      dir,
      tarball: "—",
      publint: { ok: false, status: null, findings: ["pack failed"] },
      attw: { ok: false, status: null, findings: ["pack failed"] },
    });
    continue;
  }

  const publint = runLocalBin("publint", ["run", tarball], ROOT);
  const publintResult = { ok: publint.ok, status: publint.status, findings: publintFindings(publint.output) };
  console.log(`publint: ${publint.ok ? "PASS" : `FINDINGS (exit ${publint.status})`}`);
  for (const line of publintResult.findings) console.log(`  ${line}`);

  const attw = runLocalBin(
    "attw",
    [tarball, "--format", "table", "--no-color", "--no-emoji", ...attwArgsFor(pkg.name)],
    ROOT,
  );
  const attwResult = { ok: attw.ok, status: attw.status, findings: attwFindings(attw.output) };
  console.log(`attw:    ${attw.ok ? "PASS" : `FINDINGS (exit ${attw.status})`}`);
  for (const line of attwResult.findings) console.log(`  ${line}`);

  rows.push({
    name: pkg.name,
    version: pkg.version,
    dir,
    tarball: path.relative(ROOT, tarball),
    publint: publintResult,
    attw: attwResult,
  });
}

console.log("\n\n## check:packages report\n");
console.log("| Package | Version | publint | attw |");
console.log("| --- | --- | --- | --- |");
for (const row of rows) {
  const publintCell = row.publint.ok ? "pass" : `**findings** (exit ${row.publint.status})`;
  const attwCell = row.attw.ok ? "pass" : `**findings** (exit ${row.attw.status})`;
  console.log(`| \`${row.name}\` | ${row.version} | ${publintCell} | ${attwCell} |`);
}

const reportPath = path.join(ARTIFACTS, "report.md");
fs.writeFileSync(
  reportPath,
  [
    "# check:packages report",
    "",
    "> `attw` profiles follow the module-system policy in PUBLISHING.md:",
    "> ESM-only `@md/*` packages use `--profile esm-only`; CJS `@md-code/*`",
    "> tools use `--profile node16 --ignore-rules named-exports`.",
    "> All ESM-only packages emit `.js`-suffixed relative specifiers, so no",
    "> `internal-resolution-error` ignore is needed.",
    "",
    "| Package | Version | publint | attw |",
    "| --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| \`${row.name}\` | ${row.version} | ${row.publint.ok ? "pass" : `findings (exit ${row.publint.status})`} | ${row.attw.ok ? "pass" : `findings (exit ${row.attw.status})`} |`,
    ),
    "",
    "## Findings",
    "",
    ...rows.flatMap((row) => {
      const lines = [`### ${row.name}@${row.version}`, ""];
      if (!row.publint.ok) {
        lines.push("publint:", ...row.publint.findings.map((f) => `  ${f}`), "");
      }
      if (!row.attw.ok) {
        lines.push("attw:", ...row.attw.findings.map((f) => `  ${f}`), "");
      }
      if (row.publint.ok && row.attw.ok) lines.push("clean", "");
      return lines;
    }),
  ].join("\n"),
);
console.log(`\nFull report: ${path.relative(ROOT, reportPath)}`);

const anyFinding = rows.some((row) => !row.publint.ok || !row.attw.ok);
if (hardFailure || (STRICT && anyFinding)) {
  process.exit(1);
}
