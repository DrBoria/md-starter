"use strict";

import * as path from "node:path";
import { walk } from "@md-code/utils/node/files";
import { writeJson as writeEnvelope } from "@md-code/utils/node/json";

// Strip the heavy, non-serializable internals before a candidate is written to
// the catalog or compared for freshness. bodyTree is kept: it is plain and
// JSON-serializable, and the ESLint rule rebuilds candidates from catalog
// entries via buildCandidate, which needs it.
const slimRecord = (rec, repoRoot) => {
	const { rawText, tree, ast, ...rest } = rec;
	const p = path.isAbsolute(rec.path) && repoRoot ? path.relative(repoRoot, rec.path) : rec.path;
	return { ...rest, path: p.split(path.sep).join("/") };
};

const dedupeAndSort = (records) => {
	const seen = new Set();
	const out = [];
	for (const r of records) {
		const key = `${r.path}|${r.line}|${r.name}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(r);
	}
	out.sort((a, b) =>
		a.path !== b.path
			? a.path.localeCompare(b.path)
			: a.line !== b.line
				? a.line - b.line
				: a.name.localeCompare(b.name),
	);
	return out;
};

const writeCatalog = (outPath, records) => {
	writeEnvelope(outPath, { generatedAt: new Date().toISOString(), utils: records });
};

export { walk, slimRecord, dedupeAndSort, writeCatalog, writeEnvelope };
