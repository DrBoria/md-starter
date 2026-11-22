/**
 * Single source of truth for "which workspace packages are intended for the
 * npm registry".
 *
 * Consumed by `scripts/check-packages.mjs` (publint + attw) and by the CI
 * workflow. Keep it in sync with `package.json#private`.
 *
 * Rules for membership:
 *   - `private` is not `true` (an external installer can reach it), and
 *   - the package publishes real output (`dist/` or a hand-written entry file).
 *
 * Apps (`apps/*`) are never members — they are deployment targets, not
 * libraries. Internal-only packages stay out on purpose; the `excluded` list
 * documents why, so a future reader does not re-add them by accident.
 */

import fs from "node:fs";
import path from "node:path";

/**
 * Candidate packages we intend to publish. This is a *declaration* of intent;
 * `resolvePublishablePackages` still drops anything that declares
 * `"private": true` at check time, so a stale entry can never be published or
 * checked by accident.
 */
export const publishablePackages = [
  // Design system (UI family) — ESM-only, versioned together via a linked group.
  "packages/styles", // @md/styles
  "packages/components", // @md/components
  "packages/sections", // @md/sections
  "packages/utils", // @md/utils
  // Tooling
  "packages/code-diff", // @md-code/code-diff
  "packages/follow-architecture", // @md-code/follow-architecture
  "packages/utils-uniqueness", // @md-code/utils-uniqueness
  "packages/entities-uniqueness", // @md-code/entities-uniqueness
  "packages/component-uniqueness", // @md-code/component-uniqueness
  "packages/stylelint", // @md/stylelint-config
];

/**
 * Workspace packages that are intentionally NOT published, with the reason.
 * Kept as data so `check-packages --list` can explain the omission.
 */
export const excludedPackages = [
  {
    dir: "packages/cli",
    name: "md-starter",
    reason:
      "template-scaffolding CLI (`main: dist/index.js` is unbuilt in CI and it is not part of the design-system release)",
  },
  {
    dir: "packages/eslint",
    name: "@md/eslint",
    reason: "private:true — internal shared ESLint config consumed via workspace:*",
  },
  {
    dir: "packages/tsconfig",
    name: "@md/tsconfig",
    reason: "private:true — internal tsconfig presets consumed via workspace:*",
  },
  {
    dir: "packages/types",
    name: "@md/types",
    reason: "private:true — internal type-only data package",
  },
  {
    dir: "packages/api",
    name: "@md/api",
    reason: "placeholder manifest, no sources or build",
  },
  {
    dir: "packages/infrastructure",
    name: "@md/infrastructure",
    reason: "app-internal helpers, not a library surface",
  },
  {
    dir: "packages/native",
    name: "@md/native",
    reason: "React Native sources (main: index.ts), not published as-is",
  },
];

/**
 * Filters the declared candidates down to packages whose manifests are
 * actually publishable (i.e. not `"private": true`).
 *
 * @param {string} root Repository root.
 * @returns {{ dir: string, name: string }[]} Publishable dirs with their names.
 */
export function resolvePublishablePackages(root) {
  return publishablePackages
    .map((dir) => {
      const manifestPath = path.join(root, dir, "package.json");
      /** @type {{ name: string, private?: boolean }} */
      const pkg = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      return { dir, name: pkg.name, private: pkg.private === true };
    })
    .filter((entry) => {
      if (entry.private) {
        console.warn(
          `[publishable-packages] skipping ${entry.name} (${entry.dir}) — "private": true`,
        );
        return false;
      }
      return true;
    })
    .map(({ dir, name }) => ({ dir, name }));
}
