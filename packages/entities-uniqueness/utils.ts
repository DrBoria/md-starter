"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { writeJson } from "@md-code/utils/node/json";

const walk = (dir, exts, ignoreDirs) => {
	const extSet = new Set(exts);
	const ignoreSet = new Set(ignoreDirs);
	let entries;
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return [];
	}
	const files = entries
		.filter((e) => e.isFile() && extSet.has(path.extname(e.name)))
		.map((e) => path.join(dir, e.name));
	const dirs = entries
		.filter((e) => e.isDirectory() && !ignoreSet.has(e.name) && !e.name.startsWith("."))
		.map((e) => walk(path.join(dir, e.name), exts, ignoreDirs));

	return [...files, ...dirs.flat()];
};

const relPosix = (repoRoot, abs) => path.relative(repoRoot, abs).split(path.sep).join("/");

const dedupeBy = (items, keyOf) => {
	const seen = new Set();
	const out = [];
	for (const item of items) {
		const key = keyOf(item);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(item);
	}

	return out;
};

export { walk, relPosix, dedupeBy, writeJson };
