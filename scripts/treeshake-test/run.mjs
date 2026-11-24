#!/usr/bin/env node
/**
 * Tree-shaking test for the publishable design system.
 *
 * This is the plan's main acceptance criterion (blabla.md §5, §14): a *separate
 * consumer application* installs the packed packages and its `vite build` must
 * contain only what it imports.
 *
 * What the script does, end to end:
 *   1. ensure `@md/{styles,components,utils}` are built,
 *   2. `pnpm pack` them (plus `@md/types`, a real dependency of `@md-code/components`)
 *      and install the tarballs into `test-app/` with npm — an external install,
 *      exactly like `pnpm add @md-code/components`,
 *   3. build entry A (Button + Input) and entry B (Button only) in library mode
 *      with react/react-dom/styled-components **external** (they are peers),
 *   4. assert on the emitted bundles:
 *        - A contains Button + Input, B contains Button only,
 *        - no other component leaks into either bundle,
 *        - no unused utils (date) and no heavy deps (recharts, prismjs),
 *        - React / styled-components are imported, never inlined,
 *   5. render entry A in headless Chromium (playwright-core) with a *custom*
 *      theme and read computed styles: Button background and Input radius must
 *      reflect the consumer's theme, not the defaults,
 *   6. write `RESULTS.md` next to this script.
 *
 * Exit code 1 only when an assertion actually fails. A missing browser is
 * reported as SKIP (the bundle assertions still run).
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const APP = path.join(HERE, "test-app");
// Every generated artifact — packed tarballs *and* the 1 MB vite bundles —
// lives OUTSIDE the repo: the architecture lint rule scans the workspace root,
// so build output under test-app/ would drag those bundles into lint.
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "md-treeshake-"));
const ARTIFACTS = path.join(WORK, "artifacts");
const PACKS = path.join(ARTIFACTS, "packs");
const BUNDLES = path.join(WORK, "bundles");
const RESULTS = path.join(HERE, "RESULTS.md");

const isWindows = process.platform === "win32";

/** Packages the fixture consumes, in dependency order. */
const PACKAGE_DIRS = [
  "packages/types",
  "packages/utils",
  "packages/styles",
  "packages/components",
];

/**
 * Modules that must NOT be reachable from either test entry. Asserted against
 * the resolver's module list (`modules.json`, written by the fixture's Vite
 * plugin) — not against identifiers, which the library build minifies away.
 */
const UNUSED_COMPONENT_MODULES = {
  Calendar: "@md-code/components/dist/calendar.js",
  Radio: "@md-code/components/dist/radio.js",
  Tabs: "@md-code/components/dist/tabs.js",
  Textarea: "@md-code/components/dist/textarea.js",
  Select: "@md-code/components/dist/select.js",
  Table: "@md-code/components/dist/table.js",
  Carousel: "@md-code/components/dist/carousel.js",
  HtmlEditor: "@md-code/components/dist/html-editor.js",
  TokenInputField: "@md-code/components/dist/token-input-field.js",
  SearchInput: "@md-code/components/dist/search-input.js",
};

/** Modules that must be reachable from entry A (and Input not from B). */
const USED_MODULES = {
  Button: "@md-code/components/dist/button.js",
  Input: "@md-code/components/dist/input.js",
};

/**
 * CSS fragments unique to one component inside its bundle, used as a second,
 * content-level check that the module is not merely listed but actually emits
 * its styles. (`caret-color` only exists in Input's focus rule;
 * `0 0 10px color-mix` only in Button's active shadow.)
 */
const USED_CODE_MARKERS = {
  Button: "0 0 10px color-mix",
  Input: "caret-color",
};

/** Strings that only exist inside a bundled copy of the dependency. */
const REACT_INTERNALS = [
  "__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED",
  "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE",
  "react-stack-bottom-frame",
];
const STYLED_COMPONENTS_INTERNALS = ["data-styled", "SC_ATTR"];

/** Small helpers -------------------------------------------------------- */

function log(message = "") {
  process.stdout.write(`${message}\n`);
}

function section(title) {
  log(`\n── ${title} ${"─".repeat(Math.max(0, 60 - title.length))}`);
}

function run(command, args, cwd, options = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    shell: isWindows,
    timeout: options.timeout ?? 900_000,
    env: { ...process.env, ...(options.env ?? {}) },
  });
  if (result.status !== 0 && !options.allowFailure) {
    throw new Error(
      `${command} ${args.join(" ")} failed in ${path.relative(ROOT, cwd) || "."}` +
        `\n${(result.stdout ?? "").slice(0, 3000)}\n${(result.stderr ?? "").slice(0, 3000)}`,
    );
  }
  return result;
}

function pinnedPnpmVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const match = /^pnpm@(.+)$/.exec(pkg.packageManager ?? "");
  return match ? match[1] : "latest";
}

function newestTarball(dir) {
  const candidates = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".tgz"))
    .map((file) => path.join(dir, file));
  if (candidates.length === 0) return undefined;
  return candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
}

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

/* 1. Build the libraries ----------------------------------------------- */

function ensureLibrariesBuilt() {
  const sentinels = [
    "packages/styles/dist/index.js",
    "packages/components/dist/button.js",
    "packages/utils/dist/index.js",
  ];
  const missing = sentinels.filter((file) => !fs.existsSync(path.join(ROOT, file)));
  if (missing.length === 0) {
    log("  libraries already built, reusing dist/");
    return;
  }
  log(`  building libraries (missing: ${missing.join(", ")})`);
  run(
    "npx",
    [
      "-y",
      `pnpm@${pinnedPnpmVersion()}`,
      "turbo",
      "build",
      "--filter=@md/styles",
      "--filter=@md-code/components",
      "--filter=@md-code/utils",
    ],
    ROOT,
    { env: { npm_config_manage_package_manager_versions: "false" } },
  );
}

/* 2. Pack + install the fixture ---------------------------------------- */

function packPackages() {
  fs.rmSync(PACKS, { recursive: true, force: true });
  fs.mkdirSync(PACKS, { recursive: true });
  const tarballs = {};
  for (const dir of PACKAGE_DIRS) {
    const pkgDir = path.join(ROOT, dir);
    const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
    const before = new Set(fs.readdirSync(PACKS));
    // pnpm pack rewrites `workspace:*` ranges to concrete versions, which is
    // what an external installer needs (npm cannot resolve the workspace
    // protocol).
    run("npx", ["-y", `pnpm@${pinnedPnpmVersion()}`, "pack", "--pack-destination", PACKS], pkgDir, {
      env: { npm_config_manage_package_manager_versions: "false" },
    });
    const created = fs.readdirSync(PACKS).filter((file) => !before.has(file) && file.endsWith(".tgz"));
    const tarball = created.length > 0 ? path.join(PACKS, created[0]) : newestTarball(PACKS);
    if (!tarball) throw new Error(`pnpm pack produced no tarball for ${pkg.name}`);
    tarballs[pkg.name] = tarball;
    log(`  packed ${pkg.name}@${pkg.version} → ${path.basename(tarball)}`);
  }
  return tarballs;
}

function installFixture(tarballs) {
  if (!fs.existsSync(path.join(APP, "node_modules", "vite"))) {
    log("  installing fixture dependencies (first run)…");
    run("npm", ["install", "--no-audit", "--no-fund"], APP);
  }
  log("  installing packed @md/* tarballs into the fixture…");
  run(
    "npm",
    [
      "install",
      "--no-save",
      "--no-package-lock",
      "--no-audit",
      "--no-fund",
      ...Object.values(tarballs),
    ],
    APP,
  );
}

/* 3. Build the assertion bundles --------------------------------------- */

function viteBuild(config, vars, outDir) {
  run(
    "npx",
    ["--no-install", "vite", "build", "--config", config, "--outDir", outDir, "--emptyOutDir"],
    APP,
    { env: { ...vars, NODE_ENV: "production" } },
  );
}

function assertBundleDir(entry, minified) {
  return path.join(BUNDLES, `dist-assert-${entry}${minified ? "-min" : ""}`);
}

/**
 * Build output used to be written into `test-app/`; older runs (or an
 * interrupted one) may still have left 1 MB bundles there. They are gitignored
 * build output, so removing them is safe and keeps the repo scan clean.
 */
function removeLegacyOutputDirs() {
  if (!fs.existsSync(APP)) return;
  for (const name of fs.readdirSync(APP)) {
    if (/^dist(-|$)/.test(name) && fs.statSync(path.join(APP, name)).isDirectory()) {
      fs.rmSync(path.join(APP, name), { recursive: true, force: true });
    }
  }
}

function readBundle(entry, minified) {
  const dir = assertBundleDir(entry, minified);
  const file = path.join(dir, `${entry}.js`);
  const modulesFile = path.join(dir, "modules.json");
  if (!fs.existsSync(file)) throw new Error(`missing bundle ${file}`);
  if (!fs.existsSync(modulesFile)) throw new Error(`missing module list ${modulesFile}`);
  const code = fs.readFileSync(file, "utf8");
  const buffer = Buffer.from(code);
  return {
    file,
    bytes: buffer.byteLength,
    gzip: zlib.gzipSync(buffer).byteLength,
    code,
    modules: JSON.parse(fs.readFileSync(modulesFile, "utf8")).map((id) =>
      id.split(path.sep).join("/"),
    ),
  };
}

/* 4. Assertions --------------------------------------------------------- */

function assertBundle(entry, bundle) {
  const hasModule = (marker) => bundle.modules.some((id) => id.includes(marker));
  const hasCode = (marker) => bundle.code.includes(marker);
  const label = `entry ${entry} (${bundle.bytes} B, ${bundle.modules.length} modules)`;

  record(`${label}: module graph has Button`, hasModule(USED_MODULES.Button), USED_MODULES.Button);
  record(
    `${label}: bundle emits Button styles`,
    hasCode(USED_CODE_MARKERS.Button),
    USED_CODE_MARKERS.Button,
  );
  if (entry === "a") {
    record(`${label}: module graph has Input`, hasModule(USED_MODULES.Input), USED_MODULES.Input);
    record(
      `${label}: bundle emits Input styles`,
      hasCode(USED_CODE_MARKERS.Input),
      USED_CODE_MARKERS.Input,
    );
  } else {
    record(
      `${label}: module graph does NOT have Input`,
      !hasModule(USED_MODULES.Input),
      USED_MODULES.Input,
    );
    record(
      `${label}: bundle does NOT emit Input styles`,
      !hasCode(USED_CODE_MARKERS.Input),
      USED_CODE_MARKERS.Input,
    );
  }

  record(
    `${label}: module graph has packaged @md/styles`,
    hasModule("@md/styles/dist/index.js"),
    "@md/styles/dist/index.js",
  );

  for (const [name, marker] of Object.entries(UNUSED_COMPONENT_MODULES)) {
    record(`${label}: no ${name} module`, !hasModule(marker), marker);
  }

  record(
    `${label}: no date utils module`,
    !hasModule("@md-code/utils/dist/date"),
    "@md-code/utils/dist/date",
  );
  record(`${label}: no getDateFromNow export`, !hasCode("getDateFromNow"), "getDateFromNow");
  for (const heavy of ["recharts", "prismjs"]) {
    record(`${label}: no ${heavy}`, !hasCode(heavy) && !hasModule(`node_modules/${heavy}/`), heavy);
  }

  const importsReact = /\bfrom\s*["']react["']/.test(bundle.code);
  const importsStyled = /\bfrom\s*["']styled-components["']/.test(bundle.code);
  record(`${label}: imports (external) react`, importsReact, "peer dependency");
  record(`${label}: imports (external) styled-components`, importsStyled, "peer dependency");
  for (const marker of REACT_INTERNALS) {
    record(`${label}: React not inlined (${marker})`, !hasCode(marker), marker);
  }
  for (const marker of STYLED_COMPONENTS_INTERNALS) {
    record(`${label}: styled-components not inlined (${marker})`, !hasCode(marker), marker);
  }
}

/* 5. Theme probe in headless Chromium ---------------------------------- */

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

function serveStatic(dir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      const urlPath = decodeURIComponent((request.url ?? "/").split("?")[0]);
      const relative = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.join(dir, relative);
      if (!filePath.startsWith(dir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        response.writeHead(404).end("not found");
        return;
      }
      response.writeHead(200, { "content-type": MIME[path.extname(filePath)] ?? "application/octet-stream" });
      fs.createReadStream(filePath).pipe(response);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}/`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  }
  const cache = path.join(os.homedir(), ".cache", "ms-playwright");
  if (!fs.existsSync(cache)) return undefined;
  const entries = fs.readdirSync(cache).sort().reverse();
  for (const entry of entries.filter((name) => name.startsWith("chromium_headless_shell-"))) {
    const candidate = path.join(cache, entry, "chrome-headless-shell-linux64", "chrome-headless-shell");
    if (fs.existsSync(candidate)) return candidate;
  }
  for (const entry of entries.filter((name) => name.startsWith("chromium-"))) {
    const candidate = path.join(cache, entry, "chrome-linux", "chrome");
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function themeProbe() {
  const distDir = path.join(BUNDLES, "dist-browser");
  viteBuild("vite.browser.config.mjs", {}, distDir);
  const require = createRequire(import.meta.url);
  let playwright;
  try {
    playwright = require(path.join(APP, "node_modules", "playwright-core"));
  } catch {
    return { status: "skipped", reason: "playwright-core is not installed in the fixture" };
  }

  const executablePath = findChromiumExecutable();
  const server = await serveStatic(distDir);
  let browser;
  try {
    browser = await playwright.chromium.launch({
      ...(executablePath ? { executablePath } : {}),
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
  } catch (error) {
    await server.close();
    return {
      status: "skipped",
      reason: `could not launch Chromium (${executablePath ?? "default"}: ${String(error).slice(0, 200)})`,
    };
  }

  try {
    const page = await browser.newPage();
    await page.goto(server.url, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="btn"]');
    const values = await page.evaluate(() => {
      const button = document.querySelector('[data-testid="btn"]');
      const input = document.querySelector('[data-testid="inp"]');
      const style = (element) => (element ? getComputedStyle(element) : undefined);
      return {
        buttonBackground: style(button)?.backgroundColor ?? null,
        inputRadius: style(input)?.borderRadius ?? null,
        buttonTag: button?.tagName.toLowerCase() ?? null,
        inputTag: input?.tagName.toLowerCase() ?? null,
      };
    });
    return { status: "ran", values };
  } finally {
    await browser.close();
    await server.close();
  }
}

/* Main ------------------------------------------------------------------ */

async function main() {
  fs.mkdirSync(PACKS, { recursive: true });
  fs.mkdirSync(BUNDLES, { recursive: true });
  removeLegacyOutputDirs();
  log(`  build output → ${WORK}`);

  section("1/5 build libraries");
  ensureLibrariesBuilt();

  section("2/5 pack + install into the external fixture");
  const tarballs = packPackages();
  installFixture(tarballs);

  section("3/5 assertion builds (react/styled-components external)");
  for (const [entry, minify] of [
    ["entry-a", false],
    ["entry-b", false],
    ["entry-a", true],
    ["entry-b", true],
  ]) {
    viteBuild(
      "vite.assert.config.mjs",
      { TS_ENTRY: entry, TS_MINIFY: minify ? "1" : "0" },
      assertBundleDir(entry, minify),
    );
  }

  const a = readBundle("entry-a", false);
  const b = readBundle("entry-b", false);
  const aMin = readBundle("entry-a", true);
  const bMin = readBundle("entry-b", true);

  section("4/5 bundle assertions");
  assertBundle("a", a);
  assertBundle("b", b);
  record(
    "entry A is larger than entry B (Input adds code)",
    a.bytes > b.bytes,
    `${a.bytes} B > ${b.bytes} B`,
  );

  section("5/5 custom theme in headless Chromium");
  const probe = await themeProbe();
  if (probe.status === "ran") {
    const { values } = probe;
    record(
      "Button renders with the consumer's highlighted colour (#123456)",
      values.buttonBackground === "rgb(18, 52, 86)",
      `backgroundColor = ${values.buttonBackground}`,
    );
    record(
      "Input border-radius comes from the consumer's theme (42px)",
      values.inputRadius === "42px",
      `borderRadius = ${values.inputRadius}`,
    );
    record("Button renders as <button>", values.buttonTag === "button", String(values.buttonTag));
    record("Input renders as <input>", values.inputTag === "input", String(values.inputTag));
  } else {
    log(`  SKIP  ${probe.reason}`);
  }

  writeResults({ a, b, aMin, bMin, probe });

  const failures = results.filter((result) => !result.ok);
  section("summary");
  log(`  ${results.length - failures.length}/${results.length} assertions passed`);
  if (failures.length > 0) {
    for (const failure of failures) log(`  ✗ ${failure.name}`);
    log(`\nResults: ${path.relative(ROOT, RESULTS)}`);
    process.exit(1);
  }
  log(`\nResults: ${path.relative(ROOT, RESULTS)}`);
}

function writeResults({ a, b, aMin, bMin, probe }) {
  const now = new Date().toISOString().replace("T", " ").slice(0, 19);
  const rows = results
    .map((result) => `| ${result.ok ? "✅" : "❌"} | ${result.name} | ${result.detail ?? ""} |`)
    .join("\n");
  const themeBlock =
    probe.status === "ran"
      ? [
          "| Signal | Expected | Actual |",
          "| --- | --- | --- |",
          `| Button \`background-color\` (theme \`colors.highlighted = #123456\`) | \`rgb(18, 52, 86)\` | \`${probe.values.buttonBackground}\` |`,
          `| Input \`border-radius\` (theme \`variables.border.radius = 42\`) | \`42px\` | \`${probe.values.inputRadius}\` |`,
        ].join("\n")
      : `SKIPPED: ${probe.reason}`;

  const lucideModules = b.modules.filter((id) => id.includes("/lucide-react/")).length;

  const markdown = `# Tree-shaking test — results

Generated by \`pnpm test:treeshake\` at ${now}.

The fixture \`test-app/\` is **not** part of the pnpm workspace. It installs the
packed \`@md/*\` tarballs with npm (an external install) and runs a production
\`vite build\` of two entries:

- **entry A** — \`import { Button } from "@md-code/components/button"\` +
  \`import { Input } from "@md-code/components/input"\`, rendered inside a
  \`ThemeProvider\` with a custom theme.
- **entry B** — \`Button\` only (the control).

React, react-dom and styled-components are **external** in the assertion build:
they are the packages' peers, so a consumer bundler supplies them and the
library must never inline its own copy.

## Bundle sizes

| Build | Raw | Gzip |
| --- | --- | --- |
| entry A — unminified | ${a.bytes} B | ${a.gzip} B |
| entry B — unminified | ${b.bytes} B | ${b.gzip} B |
| entry A — minified | ${aMin.bytes} B | ${aMin.gzip} B |
| entry B — minified | ${bMin.bytes} B | ${bMin.gzip} B |

Size delta (A − B, unminified): **${a.bytes - b.bytes} B** — that is the cost of
adding \`Input\` to an app that already ships \`Button\`.

> Note on minified size: the shared \`@md/styles\` chunk and the peer imports are
> present in both bundles, so the delta is the honest per-component cost.

## Known finding: the icon payload

entry B (Button only) resolves **${lucideModules} modules** from \`lucide-react\`
out of ${b.modules.length} total. \`Button\` imports \`LucideIcon\`
(\`@md-code/components/icons\`), and \`atoms/Icons/index.tsx\` does
\`import * as LucideIcons from "lucide-react"\` so it can expose
\`name: IconName\`. A namespace import cannot be tree-shaken, so the whole icon
library rides along with every component that renders an icon.

This is a **code-level coupling inside \`@md-code/components\`**, not a
\`package.json\`/\`exports\` defect — no package config fix can remove it. Follow-up
code fix (out of scope for the publication phase): replace the namespace lookup
with a per-icon module map (or an explicit icon registry) so an app ships only
the icons it names.

## Custom theme (computed styles, headless Chromium)

${themeBlock}

## Bundle assertions

Method: the fixture's Vite config writes the resolver's module list
(\`modules.json\`) next to each bundle, so "did this module survive" is answered
from the module graph — independent of minified identifiers. A second,
content-level check greps for a CSS fragment that only one component emits
(\`0 0 10px color-mix\` for Button, \`caret-color\` for Input).

| Result | Assertion | Detail |
| --- | --- | --- |
${rows}

## How to reproduce

\`\`\`bash
pnpm build            # dist/ for @md/styles, @md-code/components, @md-code/utils
pnpm test:treeshake   # packs, installs into test-app/, builds, asserts
\`\`\`
`;
  fs.writeFileSync(RESULTS, markdown);
}

main().catch((error) => {
  console.error(`\ntreeshake test failed:\n${error instanceof Error ? error.stack : String(error)}`);
  process.exit(1);
});
