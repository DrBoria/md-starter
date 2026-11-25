"use strict";

// The React overview bundle.
//
// PRIMARY PATH (published): `scripts/build-report-bundle.mjs` compiles `src/`
// with the SAME esbuild config at PACKAGE BUILD time and writes the minified
// IIFE to `dist/report/user-report/build/bundle.prebuilt.js`. This module reads
// that asset, so a published package needs neither esbuild nor React installed
// at runtime.
//
// DEV FALLBACK: when the asset is missing (a contributor running from source)
// and esbuild is resolvable, the source is compiled on the fly and cached in
// `os.tmpdir()`, keyed by the mtime+size of every source file. Only this path
// pulls in esbuild or React — the import is dynamic so loading the plugin (as
// an ESLint rule) never touches esbuild.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";
import type * as esbuildModule from "esbuild";

// Only the dev fallback calls this; the published path never resolves esbuild.
const nodeRequire = createRequire(__filename);

// The React source lives at report/user-report/src. When this module runs from
// the compiled dist/ tree, __dirname is dist/report/user-report/build (four
// levels below the package root); from source it is report/user-report/build
// (three levels). Try both so the bundle works in either layout.
const candidateRoots = [path.resolve(__dirname, "..", "..", "..", ".."), path.resolve(__dirname, "..", "..", "..")];
const PKG_ROOT = candidateRoots.find((r) => fs.existsSync(path.join(r, "report", "user-report", "src"))) ?? candidateRoots[0];
const SRC_DIR = path.join(PKG_ROOT, "report", "user-report", "src");
const ENTRY = path.join(SRC_DIR, "main.tsx");
const CACHE_DIR = path.join(os.tmpdir(), "follow-architecture-overview");
const CACHE_FILE = path.join(CACHE_DIR, "bundle.js");
const STAMP_FILE = path.join(CACHE_DIR, "stamp.json");

// The prebuilt asset. From the compiled dist/ tree __dirname is
// dist/report/user-report/build and the asset sits right here; from source (a
// test run or a dev workspace) it lives under the package's dist/ if a build
// has run. Either way a published install has it.
const PREBUILT_CANDIDATES = [
	path.join(__dirname, "bundle.prebuilt.js"),
	path.join(PKG_ROOT, "dist", "report", "user-report", "build", "bundle.prebuilt.js"),
];

// Every source file that ends up in the bundle, with the stat that tells
// whether it changed. Sorted, so the stamp is stable across runs.
// The bundle is not only `src/`: the operator vocabulary it prints comes from
// the engine (`entities/operators.ts`), and the words and condition lines come
// from `report/errorTypes/vocabulary/*` and `report/user-report/shared/describe`
// — a cached bundle must be rebuilt when THOSE files change too.
const SHARED_SOURCES = [
	path.join(PKG_ROOT, "entities", "operators.ts"),
	path.join(PKG_ROOT, "report", "user-report", "shared", "describe.ts"),
	path.join(PKG_ROOT, "report", "errorTypes", "vocabulary", "ids.ts"),
	path.join(PKG_ROOT, "report", "errorTypes", "vocabulary", "verbs.ts"),
].filter((file) => fs.existsSync(file));

const listSources = (dir: string): string[] => {
	const out: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const abs = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...listSources(abs));
		else if (/\.(jsx?|tsx?|mjs)$/.test(entry.name)) out.push(abs);
	}
	return out.sort();
};

const stampOf = (files: readonly string[]): string[] =>
	files.map((file) => {
		const stat = fs.statSync(file);
		return `${file}:${stat.size}:${stat.mtimeMs}`;
	});

const readCached = (stamp: readonly string[]): string | null => {
	try {
		const cached = JSON.parse(fs.readFileSync(STAMP_FILE, "utf8"));
		if (JSON.stringify(cached) !== JSON.stringify(stamp)) return null;
		return fs.readFileSync(CACHE_FILE, "utf8");
	} catch {
		return null;
	}
};

const writeCached = (bundle: string, stamp: readonly string[]): void => {
	try {
		fs.mkdirSync(CACHE_DIR, { recursive: true });
		fs.writeFileSync(CACHE_FILE, bundle, "utf8");
		fs.writeFileSync(STAMP_FILE, JSON.stringify(stamp), "utf8");
	} catch {
		// A read-only tmpdir is not a reason to fail the report: the bundle is
		// still in hand, it just is not cached.
	}
};

const compile = (): string => {
	const esbuild: typeof esbuildModule = nodeRequire("esbuild");
	// A package DIRECTORY, so `react/jsx-runtime` still resolves inside it. The
	// shared `@md-code/sections` / `@md-code/components` dists resolve their own
	// React; the alias keeps ONE copy (mirrors scripts/build-report-bundle.mjs).
	const root = (name: string): string => path.dirname(nodeRequire.resolve(`${name}/package.json`));
	const result = esbuild.buildSync({
		entryPoints: [ENTRY],
		bundle: true,
		write: false,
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
		logLevel: "silent",
	});
	return result.outputFiles[0].text;
};

// The published bundle: a string read from disk. No esbuild, no React, no
// source tree — this is the whole runtime path of a published package.
const readPrebuiltBundle = (): string | null => {
	for (const file of PREBUILT_CANDIDATES) {
		try {
			return fs.readFileSync(file, "utf8");
		} catch {
			// Try the next layout.
		}
	}
	return null;
};

let memoryCache: string | null = null;

// The bundle for this source stamp: the disk cache when it matches, a fresh
// compile otherwise (remembered for the next caller).
const bundleFor = (stamp: readonly string[]): string => {
	const cached = readCached(stamp);
	if (cached) return cached;
	const bundle = compile();
	writeCached(bundle, stamp);
	return bundle;
};

 
const getBundle = (): string => {
	if (memoryCache) return memoryCache;
	const prebuilt = readPrebuiltBundle();
	if (prebuilt !== null) {
		memoryCache = prebuilt;
		return memoryCache;
	}
	// Dev fallback: no build has run. Compile from source and memoise on disk.
	const stamp = stampOf([...listSources(SRC_DIR), ...SHARED_SOURCES]);
	memoryCache = bundleFor(stamp);
	return memoryCache;
};

export { getBundle, readPrebuiltBundle };
