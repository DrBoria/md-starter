import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { forgetIndexes, openIndexSection, planSection, toolFingerprint, writeSection } from "../node/index-cache";
import type { Json, Opened } from "../node/index-cache";

// ── THE STAMP ON A SECTION VALUE (INDEX-9) ─────────────────────────────────
//
// One record per file holds every tool's section, and the record HEADER (`m`,
// `s`, `h`) is shared. `status()` is the header's freshness test, so a tool that
// rewrites its own section of a changed file refreshes the header for everybody:
// every other section in that record then looked fresh although it described the
// bytes before the change.
//
// The fix is a stamp per section — `m`/`s` of the content the VALUE is true for,
// taken from the live file BEFORE it is read. A section is usable only when its
// own stamp matches the file on disk; the header keeps answering the question it
// was always able to answer (did this file change since the record was written).
//
// These tests pin the protocol from the shared module's side. The three tools'
// own suites pin it from theirs (their `index-facts.test.ts`).

const INDEX = ".turbo/md-code/file-index.jsonl";

const roots: string[] = [];
const workspace = (): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "utils-section-stamp-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "src"), { recursive: true });
	fs.writeFileSync(path.join(root, "src", "a.ts"), "export const a = 1;\n");

	return root;
};

const fileOf = (root: string): string => path.join(root, "src", "a.ts");

afterEach(() => {
	forgetIndexes();
	for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
	roots.length = 0;
});

const indexFile = (root: string): string => path.join(root, INDEX);

const open = (root: string): Opened => {
	const opened = openIndexSection({ root, option: indexFile(root) });
	if (opened === null) throw new Error("the index did not open");

	return opened;
};

const tool = toolFingerprint({ version: "1.0.0", configHash: "-", codeHash: "abc" });

const plan = (root: string, name: string) => {
	const opened = open(root);

	return planSection<Json>({ index: opened.handle, name, v: 1, tool, files: [fileOf(root)] });
};

// One section of one file, written the way a tool writes it: plan first (the index
// stats the file, so the record gets a real header), then the facts with the stamp
// that plan took before any read.
const write = (root: string, name: string, facts: Json = [name]): void => {
	const opened = open(root);
	const planned = planSection<Json>({ index: opened.handle, name, v: 1, tool, files: [fileOf(root)] });
	writeSection<Json>({
		index: opened.handle,
		file: opened.file,
		name,
		v: 1,
		tool,
		entries: [{ path: fileOf(root), facts, stamp: planned.stamps?.get(fileOf(root)) }],
	});
};

// The stored value, straight from the file: what the next process would read.
const stored = (root: string, name: string): { [key: string]: Json } => {
	const record = fs
		.readFileSync(indexFile(root), "utf8")
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((line) => JSON.parse(line))
		.find((entry) => entry.p === "src/a.ts");
	if (record === undefined) throw new Error("no record for src/a.ts");

	return record.x[name];
};

describe("a section value's stamp", () => {
	// (a) THE DEFECT, as the repro showed it: entities writes, the file changes, a
	// second tool — which stats the file — rewrites its own section and so refreshes
	// the shared header. The entities value still describes the bytes before the
	// change, and the header can no longer say so.
	it("keeps the other sections stale when one writer refreshes the header of a changed file", () => {
		const root = workspace();
		write(root, "entities");
		write(root, "utils");
		expect(plan(root, "entities").stale).toEqual([]);

		fs.writeFileSync(fileOf(root), "export const a = 1;\nexport const later = 2;\n");
		write(root, "utils");

		const entities = plan(root, "entities");
		expect(entities.stale).toEqual([fileOf(root)]);
		expect(entities.cached.size).toBe(0);
		// The writer's own section describes the new bytes: it stays usable.
		expect(plan(root, "utils").stale).toEqual([]);
	});

	// (b) Every record written before this change carries no stamp, and a value
	// nobody can date is a value the index cannot vouch for.
	it("treats a value written without a stamp as stale", () => {
		const root = workspace();
		write(root, "entities");
		// The same record, its section replaced by one shaped the old way: the header
		// is untouched (and still matches the file), the value is undated.
		const opened = open(root);
		opened.handle.section<Json>("entities").set(fileOf(root), { v: 1, tool, facts: ["old"] });
		opened.handle.flush();
		forgetIndexes();

		expect(plan(root, "entities").stale).toEqual([fileOf(root)]);
	});

	// (d) The stamp is the stat taken BEFORE the read, so a file that changes while
	// it is being parsed is stamped with the bytes the facts describe — and the next
	// run sees the change. A write-time stat would claim the NEW bytes for facts
	// computed from the old ones.
	it("stamps the stat taken before the read, not the one at write time", () => {
		const root = workspace();
		const before = fs.statSync(fileOf(root));
		const opened = open(root);
		const planned = planSection<Json>({
			index: opened.handle,
			name: "entities",
			v: 1,
			tool,
			files: [fileOf(root)],
		});
		expect(planned.stamps?.get(fileOf(root))).toEqual({ mtimeMs: before.mtimeMs, size: before.size });

		// The file is saved over while the tool parses it.
		fs.writeFileSync(fileOf(root), "export const a = 1;\nexport const later = 2;\n");
		writeSection<Json>({
			index: opened.handle,
			file: opened.file,
			name: "entities",
			v: 1,
			tool,
			entries: [{ path: fileOf(root), facts: ["computed"], stamp: planned.stamps?.get(fileOf(root)) }],
		});

		const value = stored(root, "entities");
		expect(value.m).toBe(before.mtimeMs);
		expect(value.s).toBe(before.size);
		forgetIndexes();
		expect(plan(root, "entities").stale).toEqual([fileOf(root)]);
	});

	// (c) A change that keeps mtime and size (a comment written with a preserved
	// timestamp) is invisible to `status()` and to the stamp: the index is a cache
	// keyed by the stat, not a content oracle. Not a test — a limit of the design.

	// The stamp must not make a record stale as soon as it is written: the value a
	// recompute stores carries the stat of the content it was computed from, and that
	// is the stat the next plan sees. Two runs, one stale record, then none.
	it("is stale once and fresh afterwards: a recompute writes the stamp it read", () => {
		const root = workspace();
		write(root, "entities");
		fs.writeFileSync(fileOf(root), "export const a = 1;\nexport const later = 2;\n");
		forgetIndexes();

		const planned = plan(root, "entities");
		expect(planned.stale).toEqual([fileOf(root)]);

		const opened = open(root);
		writeSection<Json>({
			index: opened.handle,
			file: opened.file,
			name: "entities",
			v: 1,
			tool,
			entries: [{ path: fileOf(root), facts: ["recomputed"], stamp: planned.stamps?.get(fileOf(root)) }],
		});
		forgetIndexes();

		// Dated, and dated with what is on disk now — not left undated.
		expect(typeof stored(root, "entities").m).toBe("number");
		const after = plan(root, "entities");
		expect(after.stale).toEqual([]);
		expect(after.cached.get(fileOf(root))).toEqual(["recomputed"]);
	});
});
