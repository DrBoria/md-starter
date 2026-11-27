import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { writeText } = require("../dist/report/output.js");

// The catalogues and reports are written WHILE another process may be reading
// them: the editor lints on every keystroke while the CLI (or another package's
// lint) rebuilds the same file. A bare `writeFileSync` empties the target before
// filling it, so a reader can see a truncated document — a parse error in a run
// that did nothing wrong. The writer must therefore replace the file in one step.
const dirs: string[] = [];

afterAll(() => {
	for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
});

const BIG = 256 * 1024;
const body = (marker: string) => `${marker}${"x".repeat(BIG)}${marker}`;

describe("an artifact is replaced, not truncated", () => {
	it("a reader sees the old document or the new one, never a prefix", async () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uu-atomic-"));
		dirs.push(dir);
		const file = path.join(dir, "catalog.json");
		const first = body("A");
		const second = body("B");
		writeText(file, first);

		// A separate process, so the write and the read really interleave.
		const script = `
			const { writeText } = require(${JSON.stringify(path.join(process.cwd(), "dist/report/output.js"))});
			const make = (marker) => marker + "x".repeat(${BIG}) + marker;
			for (let i = 0; i < 150; i += 1) writeText(${JSON.stringify(file)}, make(i % 2 === 0 ? "B" : "A"));
		`;
		const child = spawn(process.execPath, ["-e", script], { stdio: "inherit" });

		const seen = new Set<string>();
		let reads = 0;
		await new Promise<void>((resolve, reject) => {
			child.on("error", reject);
			child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`writer exited ${code}`))));
			// Read until the writer is done; every observation must be a whole document.
			let done = false;
			const stop = () => {
				done = true;
			};
			child.on("exit", stop);
			const tick = () => {
				if (done) return;
				const text = fs.readFileSync(file, "utf8");
				reads += 1;
				expect([first.length, second.length]).toContain(text.length);
				expect(text.startsWith("A") || text.startsWith("B")).toBe(true);
				const marker = text[0];
				expect(text.endsWith(marker)).toBe(true);
				seen.add(marker);
				setImmediate(tick);
			};
			tick();
		});

		expect(reads).toBeGreaterThan(0);
		// No `.tmp` left behind: the temp file is always renamed onto the target.
		expect(fs.readdirSync(dir)).toEqual(["catalog.json"]);
	});
});
