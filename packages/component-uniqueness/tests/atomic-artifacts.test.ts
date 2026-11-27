import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// The catalogue is written WHILE another process may be reading it: the editor
// lints on every keystroke while the CLI (or another package's lint) rebuilds the
// same file. A bare `writeFileSync` empties the target before filling it, so a
// reader can see a truncated document — a parse error in a run that did nothing
// wrong. The writer must therefore replace the file in one step.
const dirs: string[] = [];

afterAll(() => {
	for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
});

const CARD = (n: number) =>
	`export const Card${n} = ({ title }: { title: string }) => <article className="p-4">{title}</article>;\n`;
const BADGE = 'export const Badge = ({ label }: { label: string }) => <span className="rounded">{label}</span>;\n';

describe("the catalogue is replaced, not truncated", () => {
	it("a reader always parses a whole document, never a prefix", async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "cu-atomic-"));
		dirs.push(root);
		fs.mkdirSync(path.join(root, "canon"), { recursive: true });
		const canon = path.join(root, "canon", "Card.tsx");
		fs.writeFileSync(canon, CARD(1));
		const catalog = path.join(root, "reports", "component-catalog.json");

		// A separate process, so the write and the read really interleave.
		const dist = path.join(process.cwd(), "dist");
		const script = `
			const fs = require("node:fs");
			const { refreshCatalog } = require(${JSON.stringify(path.join(dist, "self-catalog.js"))});
			const { normalizeOptions } = require(${JSON.stringify(path.join(dist, "config.js"))});
			const config = normalizeOptions({ root: ${JSON.stringify(root)}, componentsFolder: ["canon/"], exportPath: "reports/component-catalog.json" });
			for (let i = 0; i < 40; i += 1) {
				fs.writeFileSync(${JSON.stringify(canon)}, i % 2 === 0 ? ${JSON.stringify(BADGE)} : ${JSON.stringify(CARD(1))});
				refreshCatalog(config);
			}
		`;
		const child = spawn(process.execPath, ["-e", script], { stdio: "inherit" });

		let reads = 0;
		let done = false;
		child.on("exit", () => {
			done = true;
		});
		await new Promise<void>((resolve, reject) => {
			child.on("error", reject);
			child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`writer exited ${code}`))));
			const tick = () => {
				if (done) return;
				if (fs.existsSync(catalog)) {
					const text = fs.readFileSync(catalog, "utf8");
					reads += 1;
					// Every observation must be a complete JSON document.
					const parsed = JSON.parse(text);
					expect(Array.isArray(parsed.components)).toBe(true);
					expect(text.endsWith("\n")).toBe(true);
				}
				setImmediate(tick);
			};
			tick();
		});

		expect(reads).toBeGreaterThan(0);
		// No `.tmp` left behind: the temp file is always renamed onto the target.
		expect(fs.readdirSync(path.dirname(catalog))).toEqual(["component-catalog.json"]);
	});
});
