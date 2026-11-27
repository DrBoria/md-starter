import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { main } from "../../main";

// A NOTICE is born while ONE file is read («the selector … could not be read»),
// and the run that answers from the index never reads that file again. It used
// to be lost exactly there: the warm report had no `## Not read` section at all.
// So the whole report — findings AND notices — of a warm run must be the report
// of a cold run, byte for byte.

const ARCH = {
	nodes: { root: { slug: "root", name: ".", children: ["**"] } },
	entities: [],
	rules: [],
};

// A template the CSS grammar accepts and then rejects as a selector — the same
// shape that loses the notice in the real repo (`item: (where: …)`).
const QUERY = "export const markup = (): string => String.raw`div: 5 { color: red; }`;\n";

const FILES: Record<string, string> = {
	"architecture.json": JSON.stringify(ARCH),
	"src/query.ts": QUERY,
	"src/plain.ts": "export const plainHelper = (): number => 1;\n",
};

let roots: string[] = [];

const makeRepo = (): { repo: string; out: string } => {
	const repo = fs.mkdtempSync(path.join(os.tmpdir(), "fa-warm-report-"));
	const out = fs.mkdtempSync(path.join(os.tmpdir(), "fa-warm-report-out-"));
	for (const [rel, text] of Object.entries(FILES)) {
		fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
		fs.writeFileSync(path.join(repo, rel), text);
	}
	roots.push(repo, out);

	return { repo, out };
};

// One whole command line, in process: the report the CLI writes is the thing
// under test, so nothing below `main` is called directly.
const report = (repo: string, out: string, index: string): string => {
	const file = path.join(out, "report.txt");
	const code = main(["--config", path.join(repo, "architecture.json"), "--index", index, "--out", file]);

	expect(code).toBe(0);

	return fs.readFileSync(file, "utf8");
};

afterEach(() => {
	for (const dir of roots) fs.rmSync(dir, { recursive: true, force: true });
	roots = [];
});

describe("the report of a run over the stored records", () => {
	let repo: string;
	let out: string;
	let index: string;

	beforeEach(() => {
		({ repo, out } = makeRepo());
		index = path.join(out, "index.jsonl");
	});

	it("is the report of the cold run, notices and all", () => {
		const cold = report(repo, out, index);
		const warm = report(repo, out, index);

		// The notice the reading produced is in the cold report, and in the warm one
		// exactly where it was.
		expect(cold).toContain("## Not read (1)");
		expect(cold).toContain("could not be read");
		expect(warm).toBe(cold);
	});
});
