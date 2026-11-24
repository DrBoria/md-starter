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
// in sync with that fallback. This package pulls no `@md-code/sections/code-diff`
// board, so it needs no React alias map: React resolves from its own
// `node_modules`.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const entry = path.join(pkgRoot, "report", "user-report", "src", "main.tsx");
const outfile = path.join(pkgRoot, "dist", "report", "user-report", "build", "bundle.prebuilt.js");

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
	minify: true,
	logLevel: "info",
});

const bytes = fs.statSync(outfile).size;
if (bytes < 100 * 1024) {
	throw new Error(`report bundle is suspiciously small (${bytes} bytes) — did esbuild skip React?`);
}
console.log(`report bundle: ${path.relative(pkgRoot, outfile)} (${bytes} bytes)`);
