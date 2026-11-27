import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { openIndex } from "../node/file-index";

// Section values are read from the index file only when the section is asked for.
// These tests pin that contract: what a foreign section costs, when its damage
// becomes visible, and that an untouched line survives a rewrite byte for byte.

const stands: string[] = [];

const stand = (): { root: string; file: string } => {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), "utils-lazy-"));
	stands.push(base);
	const root = path.join(base, "root");
	fs.mkdirSync(root, { recursive: true });

	return { root, file: path.join(base, "index.jsonl") };
};

afterEach(() => {
	for (const dir of stands.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const write = (root: string, rel: string, content: string): string => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);

	return abs;
};

const header = (root: string): string => `{"v":1,"root":${JSON.stringify(root)}}\n`;

describe("sections are parsed on demand", () => {
	it("reports a broken section value only when that section is asked for", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		// A record line whose `x` object is not valid JSON at all: load() can still
		// read the common part, so the breakage belongs to the section, not the line.
		fs.writeFileSync(file, `${header(root)}{"p":"a.ts","m":1,"s":2,"h":"00","x":{"uu":{"n":1},"fa":{"broken":}}}\n`);
		const index = openIndex({ root, file });

		// Opening is quiet: the header and the common part are all that is read.
		expect(index.issues).toEqual([]);
		expect(index.stats().sections).toEqual(["fa", "uu"]);
		expect(index.record("a.ts")).toMatchObject({ path: "a.ts", mtimeMs: 1, size: 2, hash: "00" });
		// `record()` needs every section, so the damage surfaces here…
		expect(index.issues).toHaveLength(1);
		expect(index.issues[0]).toContain(`${file}:2`);

		// …and the same happens on first access when the record is not read whole.
		const second = openIndex({ root, file });
		expect(second.section<{ n: number }>("uu").get("a.ts")).toEqual({ n: 1 });
		expect(second.issues).toEqual([]);
		expect(second.section("fa").get("a.ts")).toBeUndefined();
		expect(second.issues).toHaveLength(1);
		expect(second.issues[0]).toContain(`${file}:2 malformed section "fa"`);
	});

	it("answers one section and leaves the other one unread", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const written = openIndex({ root, file });
		written.section("uu").set("a.ts", { heavy: "u".repeat(5_000) });
		written.section("fa").set("a.ts", { facts: [1, 2, 3] });
		written.flush();

		const reopened = openIndex({ root, file });

		// The value comes back intact, and the other section is still on disk.
		expect(reopened.section<{ facts: number[] }>("fa").get("a.ts")).toEqual({ facts: [1, 2, 3] });
		expect(reopened.stats().sections).toEqual(["fa", "uu"]);
		expect(reopened.section<{ heavy: string }>("uu").get("a.ts")?.heavy).toHaveLength(5_000);
	});

	it("keeps a section it never read when another section is written", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const first = openIndex({ root, file });
		first.section("uu").set("a.ts", { keep: [1, 2, 3] });
		first.section("fa").set("a.ts", { old: true });
		first.flush();

		const second = openIndex({ root, file });
		second.section("fa").set("a.ts", { old: false });
		second.flush();

		const third = openIndex({ root, file });
		expect(third.section("fa").get("a.ts")).toEqual({ old: false });
		expect(third.section<{ keep: number[] }>("uu").get("a.ts")).toEqual({ keep: [1, 2, 3] });
	});

	it("drops an unread section without decoding it", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const first = openIndex({ root, file });
		first.section("uu").set("a.ts", { gone: true });
		first.section("fa").set("a.ts", { stay: true });
		first.flush();

		const second = openIndex({ root, file });
		second.section("uu").delete("a.ts");
		second.flush();
		expect(second.issues).toEqual([]);

		const third = openIndex({ root, file });
		expect(third.section("uu").get("a.ts")).toBeUndefined();
		expect(third.section("fa").get("a.ts")).toEqual({ stay: true });
	});

	it("copies untouched lines byte for byte when the index is compacted", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		write(root, "b.ts", "y\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section("uu").set("a.ts", { heavy: ["u", "u", "u"] });
		first.section("fa").set("b.ts", { facts: [] });
		first.flush();
		const before = fs
			.readFileSync(file, "utf8")
			.split("\n")
			.filter((line) => line.trim() !== "");

		openIndex({ root, file }).compact();
		const after = fs
			.readFileSync(file, "utf8")
			.split("\n")
			.filter((line) => line.trim() !== "");

		expect(after).toEqual(before);
		const reopened = openIndex({ root, file });
		expect(reopened.issues).toEqual([]);
		expect(reopened.section<{ heavy: string[] }>("uu").get("a.ts")).toEqual({ heavy: ["u", "u", "u"] });
		expect(reopened.section("fa").get("b.ts")).toEqual({ facts: [] });
	});

	it("keeps a followed version of a record when a section was never read", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		const first = openIndex({ root, file });
		first.scan();
		first.section("uu").set("a.ts", { keep: 1 });
		first.flush();

		// The file changes, so the record is rewritten (its common part moves) while
		// the foreign section is still unparsed: it must survive the rewrite.
		const second = openIndex({ root, file });
		write(root, "a.ts", "changed content\n");
		expect(second.scan().changed).toEqual(["a.ts"]);
		second.flush();
		expect(second.issues).toEqual([]);

		const third = openIndex({ root, file });
		expect(third.issues).toEqual([]);
		expect(third.section("uu").get("a.ts")).toEqual({ keep: 1 });
	});

	it("reads one section of a line without decoding the one beside it", () => {
		const { root, file } = stand();
		write(root, "a.ts", "x\n");
		write(root, "b.ts", "y\n");
		// Two records, each with a value that cannot be parsed. If reading `uu` of a
		// record also decoded its `fa`, the breakage would surface immediately.
		fs.writeFileSync(
			file,
			`${header(root)}{\"p\":\"a.ts\",\"m\":1,\"s\":1,\"h\":\"00\",\"x\":{\"uu\":{\"n\":1},\"fa\":{\"broken\":}}}\n` +
				`{\"p\":\"b.ts\",\"m\":1,\"s\":1,\"h\":\"00\",\"x\":{\"uu\":{\"n\":2},\"fa\":{\"broken\":}}}\n`,
		);
		const index = openIndex({ root, file });

		// Two lines read through one descriptor; neither foreign value is touched.
		expect(index.section<{ n: number }>("uu").get("a.ts")).toEqual({ n: 1 });
		expect(index.section<{ n: number }>("uu").get("b.ts")).toEqual({ n: 2 });
		expect(index.issues).toEqual([]);
		expect(index.stats().sections).toEqual(["fa", "uu"]);

		// Asking for the broken one is what reads it — on its own line only.
		expect(index.section("fa").get("b.ts")).toBeUndefined();
		expect(index.issues).toEqual([`${file}:3 malformed section "fa"`]);
	});
});
