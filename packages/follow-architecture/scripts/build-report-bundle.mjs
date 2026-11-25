#!/usr/bin/env node
// BUILD-TIME prebuild of the `--overview` React bundle.
//
// `report/user-report/src` is browser code with no committed build step. This
// script compiles it with esbuild — the SAME config the old runtime compile
// used — and writes ONE minified IIFE into `dist/`, so the published CLI can
// inline it WITHOUT esbuild or React installed at runtime.
//
// The runtime (`report/user-report/build/bundle.ts`) reads the asset first and
// only falls back to an on-the-fly compile in a dev workspace. Keep this config
// in sync with that fallback: the alias map is what guarantees a single React —
// the shared `@md-code/sections` / `@md-code/components` dists carry their own
// `react` and `styled-components` resolution, and a second copy would break the
// hooks the report and the sections share.

import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const entry = path.join(pkgRoot, "report", "user-report", "src", "main.tsx");
const outfile = path.join(pkgRoot, "dist", "report", "user-report", "build", "bundle.prebuilt.js");

// A package DIRECTORY, so that `react/jsx-runtime` still resolves inside it.
const root = (name) => path.dirname(require.resolve(`${name}/package.json`));

fs.mkdirSync(path.dirname(outfile), { recursive: true });

buildSync({
	entryPoints: [entry],
	outfile,
	bundle: true,
	write: true,
	format: "iife",
	platform: "browser",
	target: ["es2020"],
	jsx: "automatic",
	loader: { ".js": "jsx", ".jsx": "jsx", ".ts": "ts", ".tsx": "tsx" },
	define: { "process.env.NODE_ENV": '"production"' },
	alias: {
		react: root("react"),
		"react-dom": root("react-dom"),
		"styled-components": root("styled-components"),
	},
	minify: true,
	logLevel: "info",
});

const bytes = fs.statSync(outfile).size;
if (bytes < 100 * 1024) {
	throw new Error(`report bundle is suspiciously small (${bytes} bytes) — did esbuild skip React?`);
}
console.log(`report bundle: ${path.relative(pkgRoot, outfile)} (${bytes} bytes)`);
