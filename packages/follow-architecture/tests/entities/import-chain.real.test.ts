import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { loadArchitecture } from "../../main";
import { collectFacts } from "../../pipeline-facts";
import { createTsProject } from "../../entities/ast";
import { EDGE_FACTS } from "../../entities/kinds";
import { classifyEntities } from "../../code-entities/classify";

// The walk, against the real repository: a name taken through `@md-code/styles` must
// be judged where it is DECLARED (`themes/editor.ts`, `themes/board.ts`), the
// file that holds it must be classified as the entity the law names, and a
// consumer that is a mount (`themeProvider`) or a type-only reader keeps its
// silence. The full-run parity of the same files is checked on the overview.

const REPO = "/home/legion/Documents/fun/md-starter";
const SKIP = new Set(["node_modules", "dist", ".git"]);
const EXT = /\.[cm]?[jt]sx?$/;

const walk = (dir: string, out: string[] = []): string[] => {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (SKIP.has(entry.name)) continue;
		const abs = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(abs, out);
		else if (EXT.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(path.relative(REPO, abs).replace(/\\/g, "/"));
	}

	return out;
};

let arch;
let project;
let repoFiles: string[];

beforeAll(() => {
	arch = loadArchitecture(path.join(REPO, "architecture.yaml"));
	arch.repoRoot = REPO;
	repoFiles = walk(path.join(REPO, "packages"));
	project = createTsProject({ repoRoot: REPO, aliases: arch.aliases ?? {} });
});

const analysis = (rel: string) => {
	const abs = path.join(REPO, rel);
	const { candidates, fileFacts } = collectFacts(abs, arch, project, repoFiles);
	const classified = classifyEntities(candidates, arch.entities ?? {}, arch, fileFacts);
	const facts = { ...fileFacts, entities: classified.present, repoFiles };

	return {
		present: classified.present,
		pieces: classified.candidates,
		facts: fileFacts,
		imports: EDGE_FACTS.import(facts),
		typeImports: EDGE_FACTS.typeImport(facts),
	};
};

describe("a named import through the real barrels", () => {
	it("reaches the file declaring `codeEditor` (a theme) from CodePreview", () => {
		const file = analysis("packages/components/atoms/CodePreview/index.tsx");
		const edge = file.imports.find((e) => e.what.includes("`codeEditor`"));

		expect(edge?.path).toBe("packages/styles/themes/editor.ts");
		// The reader is a component, not a mount: the theme law is the one that judges it.
		expect(file.present).not.toContain("themeProvider");
	});

	it("reaches the file declaring `reportPanelTheme` from FolderBrowser", () => {
		const file = analysis("packages/sections/default/report/FolderBrowser/index.tsx");
		const edge = file.imports.find((e) => e.what.includes("`reportPanelTheme`"));

		expect(edge?.path).toBe("packages/styles/themes/zones/report.ts");
	});

	it("reaches the file declaring `codeBoard` from CodeDiff", () => {
		const file = analysis("packages/sections/default/data-display/CodeDiff/index.tsx");
		const edge = file.imports.find((e) => e.what.includes("`codeBoard`"));

		expect(edge?.path).toBe("packages/styles/themes/board.ts");
	});

	// The mount imports the theme and the chain must reach it — that is what
	// `theme.import` judges. The file is allowed to hold it because the file itself
	// is the mount (`themeProvider`), not because some piece of it is one.
	it("reaches the file declaring `reportTheme` from a page's mount", () => {
		const file = analysis("packages/utils-uniqueness/report/user-report/src/main.tsx");
		const edge = file.imports.find((e) => e.what.includes("`reportTheme`"));

		expect(edge?.path).toBe("packages/styles/themes/zones/report.ts");
		expect(file.present).toContain("themeProvider");
	});

	it("reads every mounting entry as the mount — and only the entry as the mount", () => {
		for (const rel of [
			"packages/follow-architecture/report/user-report/src/main.tsx",
			"packages/utils-uniqueness/report/user-report/src/main.tsx",
			"packages/entities-uniqueness/report/user-report/src/main.tsx",
			"packages/component-uniqueness/report/user-report/src/main.tsx",
		]) {
			const file = analysis(rel);

			expect(file.present).toContain("themeProvider");
			// The `node`/`data`/`root` constants and the render callback are not the mount.
			expect(file.pieces.filter((p) => p.entity === "themeProvider")).toEqual([]);
		}
	});

	it("finds exactly one barrel in a barrel that also holds comments", () => {
		const file = analysis("packages/styles/index.ts");

		expect(file.present).toEqual(["barrel"]);
		expect(file.pieces.filter((p) => p.entity === "barrel")).toEqual([]);
	});

	it("does not drag Button's `Loader` anywhere it may not be", () => {
		const file = analysis("packages/components/molecules/Button/index.tsx");
		// The alias already points at the declaring file, so the edge keeps its
		// module form — and no edge of this component reaches a theme.
		const edge = file.imports.find((e) => e.path === "packages/components/atoms/Loading/index.tsx");

		expect(edge).toBeDefined();
		expect(file.imports.some((e) => e.path.startsWith("packages/styles/themes/"))).toBe(false);
	});

	it("keeps a component's type-only import a type relation, not a theme one", () => {
		const file = analysis("packages/components/atoms/Surface/index.tsx");
		expect(file.typeImports.length).toBeGreaterThan(0);
		for (const edge of file.typeImports) expect(edge.path.startsWith("packages/styles/themes/")).toBe(false);
	});
});
