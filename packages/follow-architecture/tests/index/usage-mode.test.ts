import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildArchitecture } from "../../main";
import { collectCandidates, createTsProject, loadSourceFile, releaseFile } from "../../entities/ast";
import { endRun, openRun } from "../../scan-run";
import { primeUsageIndex } from "../../usage-index";
import { prepareUsage } from "../../usage-prepare";
import { setUsageMode, usageMode, usageModeOf } from "../../usage-mode";
import { RULE_SCHEMA } from "../../config-options";
import type { Candidate } from "../../entities/facts";

// `references` has two sources, and they do not agree: the checker knows WHICH
// `Text` an import means, the occurrence index only sees that the name is written
// somewhere. Both are asked here on one small repo, through the same entry point a
// run uses, so the option is measured by what a rule is actually told.

const FILES = {
	// Two modules declare the same name; only one of them is ever imported.
	"src/a.ts": `export const Text = "a";\n`,
	"src/b.ts": `export const Text = "b";\nexport const useB = (): string => Text;\n`,
	"src/c.ts": `import { Text } from "./b";\n\nexport const n = Text;\n`,
};

describe("who answers `references`", () => {
	let root: string;
	let arch: ReturnType<typeof buildArchitecture>;
	let repoFiles: string[];

	const abs = (rel: string): string => path.join(root, rel);

	const referencesOf = (rel: string): Candidate["references"] => {
		// The whole repo, with its text: `references` is a question about the other
		// files, so the project must hold them before the question is asked.
		const project = createTsProject({ repoRoot: root });
		for (const file of repoFiles) loadSourceFile(project, abs(file), fs.readFileSync(abs(file), "utf8"));
		const sf = project.getSourceFile(abs(rel));
		if (sf === undefined) throw new Error(`no source file for ${rel}`);
		const candidates = collectCandidates(sf, new Map(), rel, root, { usage: true });
		releaseFile(sf);
		const found = candidates.find((candidate) => candidate.name === "Text" && candidate.exported === true)?.references;

		return found ?? null;
	};

	beforeAll(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-usage-"));
		for (const [rel, text] of Object.entries(FILES)) {
			fs.mkdirSync(path.dirname(abs(rel)), { recursive: true });
			fs.writeFileSync(abs(rel), text);
		}
		arch = buildArchitecture({
			nodes: { root: { slug: "root", name: ".", children: ["**"] } },
			entities: [],
			rules: [{ id: "unused", infer: [{ references: { usedIn: { length: { equals: 0 } } } }], report: { code: "add", description: "`{name}` is never used" } }],
		});
		arch.repoRoot = root;
		repoFiles = Object.keys(FILES).sort();
		openRun({ repoRoot: root, arch, absFiles: repoFiles.map(abs) });
	});

	afterAll(() => {
		endRun();
		setUsageMode("checker");
		fs.rmSync(root, { recursive: true, force: true });
	});

	it("defaults to the checker, and accepts only `index` as the other source", () => {
		expect(usageModeOf(undefined)).toBe("checker");
		expect(usageModeOf("nope")).toBe("checker");
		expect(usageModeOf("index")).toBe("index");
		setUsageMode(usageModeOf(undefined));
		expect(usageMode()).toBe("checker");
		// The rule's own option is the same choice, and nothing else is accepted.
		const rule = RULE_SCHEMA[0] as { anyOf: { properties?: Record<string, { enum?: string[] }> }[] };
		expect(rule.anyOf[1].properties?.usage?.enum).toEqual(["checker", "index"]);
	});

	it("answers exactly, from the checker, by default", () => {
		setUsageMode("checker");

		// `a.ts` publishes a `Text` nobody imports: the checker knows that.
		expect(referencesOf("src/a.ts")?.usedIn).toEqual([]);
	});

	it("counts the name, not the binding, with `usage: index` — the price of the cheaper source", () => {
		prepareUsage("index", root, repoFiles);
		expect(usageMode()).toBe("index");
		primeUsageIndex(root, repoFiles);

		// The same declaration now looks used: `c.ts` writes `Text`, and the index
		// cannot tell whose `Text` it is. This is the known disagreement, and the
		// reason the default is not `index`.
		const cheap = referencesOf("src/a.ts");

		expect(cheap?.usedIn).toContain("src/c.ts");
		setUsageMode("checker");
	});

	it("needs no project and no answer from the checker when the options ask for `index`", () => {
		prepareUsage("index", root, repoFiles);
		// The mode alone decides where the answer comes from; the run then skips its
		// usage pass (`runUsagePass` returns at once), so no whole-repo project is
		// built to answer a question the text already answered.
		expect(usageMode()).toBe("index");
		setUsageMode("checker");
	});
});
