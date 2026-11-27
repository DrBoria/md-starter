"use strict";

import * as fs from "node:fs";
import * as path from "node:path";
import { walk } from "@md-code/utils/node/files";
import { writeJson as writeEnvelope } from "@md-code/utils/node/json";

const dedupeAndSort = (components) => {
	const seen = new Set();
	const out = [];
	for (const c of components) {
		const key = JSON.stringify({ n: c.name, ...c });
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(c);
	}
	out.sort((a, b) => (a.name + a.tag + a.path).localeCompare(b.name + b.tag + b.path));
	return out;
};

const writeCatalog = (outPath, components) => {
	writeEnvelope(outPath, { generatedAt: new Date().toISOString(), components });
};

const buildDirNameMap = (repoRoot, registryPath) => {
	const map = new Map();
	const regPath = registryPath || path.join(repoRoot, "reports", "component-registry.json");
	if (!fs.existsSync(regPath)) return map;
	try {
		const reg = JSON.parse(fs.readFileSync(regPath, "utf8"));
		for (const [name, dirs] of Object.entries((reg && reg.names) || {}) as [string, any][]) {
			for (const d of dirs) {
				if (!map.has(d)) map.set(d, name);
			}
		}
	} catch {}
	return map;
};

const componentNameFor = (fileAbs, repoRoot, dirNameMap) => {
	const dir = path.dirname(fileAbs);
	let name = path.basename(fileAbs).replace(/\.[^.]+$/, "");
	const isFileScoped = /^(index|styles|types|constants|utils|hooks|test|stories)$/i.test(name);
	let up = dir;
	if (/^[A-Z][A-Za-z0-9]*$/.test(path.basename(dir)) && isFileScoped) {
		name = path.basename(dir);
	} else {
		for (let i = 0; i < 4; i += 1) {
			const parent = path.dirname(up);
			if (parent === up) break;
			const bn = path.basename(parent);
			if (/^[A-Z][A-Za-z0-9]*$/.test(bn)) {
				up = parent;
				if (isFileScoped) name = bn;
				break;
			}
			up = parent;
		}
	}
	const relDir = path.relative(repoRoot, dir).split(path.sep).join("/");
	const relUp = path.relative(repoRoot, up).split(path.sep).join("/");
	const regName = dirNameMap.get(relDir) || dirNameMap.get(relUp);
	if (regName) name = regName;
	return name;
};

export { walk, dedupeAndSort, writeCatalog, writeEnvelope, buildDirNameMap, componentNameFor };
