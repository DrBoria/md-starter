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
// pulls in esbuild or React.
//
// Required LAZILY from `./html/shell.js`: loading the ESLint rule must never
// pull in esbuild or React.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";

// The lazy CommonJS loader the dev fallback needs. `createRequire` keeps the
// resolution inside this module without hiding a bare `require` call (the same
// shape follow-architecture's bundle uses).
const nodeRequire = createRequire(__filename);

// The React source lives at report/user-report/src. When this module runs from
// the compiled dist/ tree, __dirname is dist/report/user-report/build (four
// levels below the package root); from source it is report/user-report/build
// (three levels). Try both so the bundle works in either layout.
const candidateRoots = [path.resolve(__dirname, "..", "..", "..", ".."), path.resolve(__dirname, "..", "..", "..")];
const PKG_ROOT = candidateRoots.find((r) => fs.existsSync(path.join(r, "report", "user-report", "src"))) ?? candidateRoots[0];
const SRC_DIR = path.join(PKG_ROOT, "report", "user-report", "src");
const ENTRY = path.join(SRC_DIR, "main.tsx");
const CACHE_DIR = path.join(os.tmpdir(), "entities-uniqueness-overview");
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

const listSources = (dir) => {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const abs = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...listSources(abs));
		else if (/\.(jsx?|tsx?|mjs)$/.test(entry.name)) out.push(abs);
	}

	return out.sort();
};

const stampOf = (files) =>
	files.map((file) => {
		const stat = fs.statSync(file);

		return `${file}:${stat.size}:${stat.mtimeMs}`;
	});

const readCached = (stamp) => {
	try {
		const cached = JSON.parse(fs.readFileSync(STAMP_FILE, "utf8"));
		if (JSON.stringify(cached) !== JSON.stringify(stamp)) return null;

		return fs.readFileSync(CACHE_FILE, "utf8");
	} catch {
		return null;
	}
};

const writeCached = (bundle, stamp) => {
	try {
		fs.mkdirSync(CACHE_DIR, { recursive: true });
		fs.writeFileSync(CACHE_FILE, bundle, "utf8");
		fs.writeFileSync(STAMP_FILE, JSON.stringify(stamp), "utf8");
	} catch {
		// A read-only tmpdir is not a reason to fail the report: the bundle is
		// in hand, it just is not cached.
	}
};

// The published bundle: a string read from disk. No esbuild, no React, no
// source tree — this is the whole runtime path of a published package.
const readPrebuiltBundle = () => {
	for (const file of PREBUILT_CANDIDATES) {
		try {
			return fs.readFileSync(file, "utf8");
		} catch {
			// Try the next layout.
		}
	}

	return null;
};

// A package DIRECTORY, so that `react/jsx-runtime` still resolves inside it.
const ROOT = (name) => path.dirname(nodeRequire.resolve(`${name}/package.json`));

const compile = () => {
	const esbuild = nodeRequire("esbuild");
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
		// The view is a linked package with its own `node_modules`: without an
		// alias the bundle carries two Reacts and the hooks of one read the
		// dispatcher of the other.
		alias: {
			react: ROOT("react"),
			"react-dom": ROOT("react-dom"),
			"styled-components": ROOT("styled-components"),
		},
		minify: true,
		logLevel: "silent",
	});

	return result.outputFiles[0].text;
};

// The view lives in a package shipped as compiled `dist`: its files change
// without any change under `src`, and a stamp that ignored them served a bundle
// built from the previous build of the package.
// The view is a package shipped as compiled `dist`: its files change without any
// change under `src`, and a stamp that ignored them served a bundle built from
// the previous build of the package. The package is not necessarily installed
// next to this file (pnpm hoists it), so it is RESOLVED, not assumed.
// The compiled entry is the only subpath the package exports, so the DIST
// directory is derived from it rather than read out of `package.json`.
const vendorDist = () => {
	try {
		return path.dirname(nodeRequire.resolve("@md-code/sections/code-diff/board", { paths: [__dirname] }));
	} catch {
		return null;
	}
};

const vendorSources = () => {
	const dist = vendorDist();
	if (dist === null) return [];

	try {
		return listSources(dist).filter((file) => file.endsWith(".js"));
	} catch {
		return [];
	}
};

let memoryCache = null;

const getBundle = () => {
	if (memoryCache) return memoryCache;

	const prebuilt = readPrebuiltBundle();
	if (prebuilt !== null) {
		memoryCache = prebuilt;

		return prebuilt;
	}

	// Dev fallback: no build has run. Compile from source and memoise on disk.
	const stamp = stampOf([...listSources(SRC_DIR), ...vendorSources()]);
	const cached = readCached(stamp);
	if (cached) {
		memoryCache = cached;

		return cached;
	}

	const bundle = compile();
	writeCached(bundle, stamp);
	memoryCache = bundle;

	return bundle;
};

export {  getBundle, readPrebuiltBundle  };
