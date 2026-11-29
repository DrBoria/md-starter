#!/usr/bin/env node
/**
 * Proves the *published* lint toolchain works without `file:` links.
 *
 * A clean temp project (outside the pnpm workspace) installs the packed
 * tarballs of the whole closure — `@md-code/config`, `@md-code/follow-architecture`,
 * the three uniqueness scanners and `@md-code/utils` they share — plus a real
 * ESLint. It then runs ESLint twice:
 *
 *   1. `@md-code/config/eslint/architecture` against a minimal `architecture.yaml` with one
 *      file in the wrong place: exits non-zero with the "not an entry this
 *      folder declares" finding for `src/stray.ts`, `src/index.ts` stays clean.
 *   2. `@md-code/config/eslint/products` (the uu/eu/cu fragment, configured for THIS project
 *      through `products.configure()`) against a real utility copied from
 *      `packages/utils` and an identical copy of it: the copy is reported by
 *      `md-code-utils/utils-uniqueness`, the canon stays clean. A non-null
 *      `ruleId` in the JSON output is the proof that the plugins were resolved
 *      from the installed tarballs, not from a workspace link.
 *
 * Also asserts that `@md-code/config` actually DECLARES its runtime dependencies —
 * a package that requires a sibling at runtime but lists no `dependencies` is
 * broken for every consumer — and that the products fragment writes its
 * catalogues to a cache directory rather than into the consumer's repo.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
// The consumer project and its packs live OUTSIDE the repo: the architecture
// rule scans the repo root, so a fixture project installed under `.artifacts`
// would be picked up as project source by any lint run in this workspace.
const ARTIFACTS = path.join(os.tmpdir(), "md-eslint-tarball-test");
const PACKS = path.join(ARTIFACTS, "packs");
const PROJECT = path.join(ARTIFACTS, "project");
const REPORT = path.join(HERE, "REPORT.md");

const isWindows = process.platform === "win32";
const ESLINT_RANGE = "^9.9.1";

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function run(command, args, cwd, options = {}) {
  return spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    shell: isWindows,
    timeout: options.timeout ?? 900_000,
    env: { ...process.env, ...(options.env ?? {}) },
  });
}

function mustRun(command, args, cwd, options) {
  const result = run(command, args, cwd, options);
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed in ${path.relative(ROOT, cwd)}\n` +
        `${(result.stdout ?? "").slice(-3000)}\n${(result.stderr ?? "").slice(-3000)}`,
    );
  }
  return result;
}

/** ESLint `--format json` output → a flat list of messages (a crash yields []). */
function parseMessages(stdout) {
  try {
    return JSON.parse(stdout).flatMap((file) => file.messages ?? []);
  } catch {
    return [];
  }
}

function pinnedPnpmVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const match = /^pnpm@(.+)$/.exec(pkg.packageManager ?? "");
  return match ? match[1] : "latest";
}

/** Packs a workspace package and returns the tarball path. */
function pack(dir) {
  const pkgDir = path.join(ROOT, dir);
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
  // Only packages that ship a build need dist/ to exist; source-only packages
  // (@md-code/config is plain .js) are packed as they are.
  const shipsDist = JSON.stringify(pkg.exports ?? {}).includes("./dist/") ||
    String(pkg.main ?? "").includes("dist/");
  if (shipsDist && !fs.existsSync(path.join(pkgDir, "dist"))) {
    throw new Error(`${pkg.name} ships dist/ but has none — build it before this test`);
  }
  const before = new Set(fs.readdirSync(PACKS));
  mustRun(
    "npx",
    ["-y", `pnpm@${pinnedPnpmVersion()}`, "pack", "--pack-destination", PACKS],
    pkgDir,
    { env: { npm_config_manage_package_manager_versions: "false" } },
  );
  const created = fs
    .readdirSync(PACKS)
    .filter((file) => !before.has(file) && file.endsWith(".tgz"));
  if (created.length === 0) throw new Error(`pnpm pack produced no tarball for ${pkg.name}`);
  console.log(`  packed ${pkg.name}@${pkg.version} → ${created[0]}`);
  return { tarball: path.join(PACKS, created[0]), pkg };
}

function writeProjectFiles() {
  fs.mkdirSync(path.join(PROJECT, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(PROJECT, "package.json"),
    JSON.stringify(
      { name: "md-lint-tarball-consumer", version: "0.0.0", private: true, type: "module" },
      null,
      2,
    ),
  );

  // Minimal but real architecture: `src/` declares exactly one allowed entry.
  fs.writeFileSync(
    path.join(PROJECT, "architecture.yaml"),
    [
      "# Consumer-authored architecture: src/ holds only index.ts.",
      "nodes:",
      "  src:",
      "    slug: src",
      "    name: src",
      "    children:",
      "      - index.ts",
      "",
    ].join("\n"),
  );

  // The allowed file. It declares nothing, so the architecture needs no role
  // for it — the point is that the correctly-placed file produces no finding.
  fs.writeFileSync(path.join(PROJECT, "src", "index.ts"), "export {};\n");

  // The file in the wrong place — this is the expected finding.
  fs.writeFileSync(
    path.join(PROJECT, "src", "stray.ts"),
    "export const stray = 2;\n",
  );

  fs.writeFileSync(
    path.join(PROJECT, "eslint.config.mjs"),
    [
      'import architecture from "@md-code/config/eslint/architecture";',
      "",
      "export default architecture;",
      "",
    ].join("\n"),
  );

  // The products fragment, configured for THIS project: there is no
  // `packages/utils` here, so the canon folder is named explicitly. `root` is
  // left out on purpose — each rule anchors it on the file being linted.
  fs.writeFileSync(
    path.join(PROJECT, "eslint.products.mjs"),
    [
      'import products from "@md-code/config/eslint/products";',
      "",
      "export default products.configure({",
      '  utilsFolder: ["src/utils"],',
      '  componentsFolder: ["src"],',
      '  entitiesRoots: ["src"],',
      "});",
      "",
    ].join("\n"),
  );

  // A REAL utility from `packages/utils`, plus a byte-identical copy of it.
  // The canon lives in `src/utils` (the configured canon folder), the copy is
  // application code — which is exactly the finding `utils-uniqueness` exists
  // for. Text is copied verbatim so the verdict does not depend on similarity
  // tuning.
  const canonSource = fs.readFileSync(path.join(ROOT, "packages/utils/text/toKebabCase.ts"), "utf8");
  fs.mkdirSync(path.join(PROJECT, "src", "utils"), { recursive: true });
  fs.mkdirSync(path.join(PROJECT, "src", "copy"), { recursive: true });
  fs.writeFileSync(path.join(PROJECT, "src", "utils", "toKebabCase.ts"), canonSource);
  fs.writeFileSync(path.join(PROJECT, "src", "copy", "toKebabCase.ts"), canonSource);
}

function writeReport() {
  const failures = results.filter((result) => !result.ok);
  const markdown = `# Tarball ESLint toolchain test

Generated by \`pnpm test:tarball-eslint\`.

A clean project outside the workspace installs the **packed tarballs** of the
whole closure — \`@md-code/config\`, \`@md-code/follow-architecture\`, the three
uniqueness scanners and \`@md-code/utils\` — (no \`file:\` links, no workspace)
and runs ESLint twice: against a minimal \`architecture.yaml\`, and against a real
duplicated utility through \`@md-code/config/eslint/products\`.

| Result | Assertion | Detail |
| --- | --- | --- |
${results.map((result) => `| ${result.ok ? "✅" : "❌"} | ${result.name} | ${result.detail ?? ""} |`).join("\n")}

Reproduce:

\`\`\`bash
pnpm build                 # dist/ for @md-code/config? (source-only) and the scanners
pnpm test:tarball-eslint
\`\`\`
`;
  fs.writeFileSync(REPORT, markdown);
  return failures.length;
}

async function main() {
  fs.rmSync(ARTIFACTS, { recursive: true, force: true });
  fs.mkdirSync(PACKS, { recursive: true });
  fs.mkdirSync(PROJECT, { recursive: true });

  console.log("\n── pack tarballs ──────────────────────────────────────────");
  const eslint = pack("packages/eslint");
  const followArchitecture = pack("packages/follow-architecture");
  const utilsUniqueness = pack("packages/utils-uniqueness");
  const entitiesUniqueness = pack("packages/entities-uniqueness");
  const componentUniqueness = pack("packages/component-uniqueness");
  const codeUtils = pack("packages/utils");

  console.log("\n── install into a clean project ───────────────────────────");
  writeProjectFiles();
  mustRun(
    "npm",
    [
      "install",
      "--no-audit",
      "--no-fund",
      `eslint@${ESLINT_RANGE}`,
      eslint.tarball,
      followArchitecture.tarball,
      utilsUniqueness.tarball,
      entitiesUniqueness.tarball,
      componentUniqueness.tarball,
      codeUtils.tarball,
    ],
    PROJECT,
  );
  console.log("  installed");

  console.log("\n── assertions ─────────────────────────────────────────────");
  // 1. Installed copies must be real directories, not links back to the repo.
  for (const name of [
    "@md-code/config",
    "@md-code/follow-architecture",
    "@md-code/utils-uniqueness",
    "@md-code/entities-uniqueness",
    "@md-code/component-uniqueness",
    "@md-code/utils",
  ]) {
    const installed = path.join(PROJECT, "node_modules", name);
    const isLink = fs.existsSync(installed) && fs.lstatSync(installed).isSymbolicLink();
    record(`${name} installed as an independent package`, fs.existsSync(installed) && !isLink);
  }

  // 2. The scanner is requirable from the consumer project.
  const requireScanner = run(
    process.execPath,
    ["-e", "require('@md-code/entities-uniqueness'); console.log('ok')"],
    PROJECT,
  );
  record("scanner tarball is requireable", requireScanner.status === 0, requireScanner.stdout.trim());

  // 3. The ESLint config package declares its runtime dependencies.
  const eslintManifest = JSON.parse(
    fs.readFileSync(path.join(PROJECT, "node_modules", "@md-code/config", "package.json"), "utf8"),
  );
  const declared = Object.keys({ ...(eslintManifest.dependencies ?? {}), ...(eslintManifest.peerDependencies ?? {}) });
  const WANTED = [
    "@md-code/follow-architecture",
    "@md-code/utils-uniqueness",
    "@md-code/entities-uniqueness",
    "@md-code/component-uniqueness",
  ];
  for (const name of WANTED) {
    record(
      `@md-code/config declares ${name} as a dependency`,
      declared.includes(name),
      declared.length ? `declared: ${declared.join(", ")}` : "no dependencies field",
    );
  }

  // 4. The lint run itself: stray.ts must fail with the placement finding.
  const strayRun = run("npx", ["--no-install", "eslint", "src/stray.ts", "--format", "json"], PROJECT);
  let strayMessages = [];
  try {
    const parsed = JSON.parse(strayRun.stdout);
    strayMessages = parsed.flatMap((file) => file.messages ?? []);
  } catch {
    strayMessages = [];
  }
  const placementFinding = strayMessages.find((message) =>
    String(message.message).includes("is not an entry this folder declares"),
  );
  record(
    "eslint reports the placement finding on src/stray.ts",
    Boolean(placementFinding),
    placementFinding ? String(placementFinding.message).split("\n")[0] : `exit ${strayRun.status}: ${(strayRun.stderr ?? "").slice(0, 200)}`,
  );
  record("eslint exits non-zero on the finding", strayRun.status !== 0, `exit ${strayRun.status}`);

  // 5. The allowed file stays clean (no false positive).
  const cleanRun = run("npx", ["--no-install", "eslint", "src/index.ts", "--format", "json"], PROJECT);
  let cleanMessages = [];
  try {
    const parsed = JSON.parse(cleanRun.stdout);
    cleanMessages = parsed.flatMap((file) => file.messages ?? []);
  } catch {
    cleanMessages = [];
  }
  record(
    "eslint reports nothing on src/index.ts",
    cleanRun.status === 0 && cleanMessages.length === 0,
    `exit ${cleanRun.status}, ${cleanMessages.length} message(s)`,
  );

  // 6. The optional peer must NOT be installed: nothing here asks for a report
  // page, and dragging a React tree into a lint-only consumer is the scenario
  // `peerDependenciesMeta.optional` exists for.
  record(
    "@md-code/sections is not installed (optional peer)",
    !fs.existsSync(path.join(PROJECT, "node_modules", "@md-code", "sections")),
  );

  // 7. The products fragment, through the CLI, against the installed tarballs.
  const productsRun = run(
    "npx",
    ["--no-install", "eslint", "src/copy/toKebabCase.ts", "--config", "eslint.products.mjs", "--format", "json"],
    PROJECT,
  );
  const productsMessages = parseMessages(productsRun.stdout);
  const uuFinding = productsMessages.find((message) => message.ruleId === "md-code-utils/utils-uniqueness");
  record(
    "eslint reports the copied util as a duplicate of the canon",
    Boolean(uuFinding),
    uuFinding
      ? String(uuFinding.message).split("\n")[0]
      : `exit ${productsRun.status}: ${(productsRun.stderr ?? "").slice(0, 300)}`,
  );
  record(
    "the duplicate finding is an error (severity 2)",
    uuFinding ? uuFinding.severity === 2 : false,
    uuFinding ? `severity ${uuFinding.severity}` : "no finding",
  );

  // The canon itself is never the offender: same rule, same run setup, no finding.
  const canonRun = run(
    "npx",
    ["--no-install", "eslint", "src/utils/toKebabCase.ts", "--config", "eslint.products.mjs", "--format", "json"],
    PROJECT,
  );
  const canonUu = parseMessages(canonRun.stdout).filter((message) => message.ruleId === "md-code-utils/utils-uniqueness");
  record(
    "the canon util produces no utils-uniqueness finding",
    canonRun.status === 0 && canonUu.length === 0,
    `exit ${canonRun.status}, ${canonUu.length} finding(s)`,
  );

  // 8. The catalogues went to the consumer's cache, not into its repo.
  record(
    "catalogues are written under node_modules/.cache/@md-code/config",
    fs.existsSync(path.join(PROJECT, "node_modules", ".cache", "@md", "eslint", "utils-catalog.json")),
  );
  record("no reports/ directory was created in the consumer project", !fs.existsSync(path.join(PROJECT, "reports")));

  const failures = writeReport();
  console.log("\n── summary ────────────────────────────────────────────────");
  console.log(`  ${results.length - failures}/${results.length} assertions passed`);
  console.log(`  report: ${path.relative(ROOT, REPORT)}`);
  if (failures > 0) process.exit(1);
}

main().catch((error) => {
  console.error(`\neslint tarball test failed:\n${error instanceof Error ? error.stack : String(error)}`);
  process.exit(1);
});
