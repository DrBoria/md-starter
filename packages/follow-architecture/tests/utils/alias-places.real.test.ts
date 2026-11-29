import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import { loadArchitecture } from "../../main";
import { resolveImport } from "../../utils/imports";
import { createTsProject, loadSourceFile } from "../../entities/ast";

// The same aliases, against the real repository: a package that publishes
// subpaths (`@md-code/components`, `@md-code/sections`) must resolve to the source
// of the subpath, and a plain folder alias (`@md-code/styles`) must keep working.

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

const aliases = loadArchitecture(path.join(REPO, "architecture.yaml")).aliases;
const repoFiles = walk(path.join(REPO, "packages"));
const from = (rel: string) => {
	const abs = path.join(REPO, rel);
	const project = createTsProject({ repoRoot: REPO, aliases });

	return loadSourceFile(project, abs, fs.readFileSync(abs, "utf8"));
};

describe("the repository's own aliases", () => {
	const sf = from("packages/sections/default/report/FindingsTable/Row/index.tsx");
	const resolve = (specifier: string) => resolveImport(sf, specifier, { repoRoot: REPO, aliases, repoFiles });

	it("a subpath of a package that publishes subpaths resolves to its source", () => {
		expect(resolve("@md-code/components/chip")).toBe("packages/components/atoms/Chip/index.tsx");
	});

	it("a deep subpath resolves to its source", () => {
		expect(resolve("@md-code/sections/code-diff/board")).toBe("packages/sections/default/data-display/CodeDiff/board/index.tsx");
	});

	it("a folder alias resolves the folder's entry file", () => {
		expect(resolve("@md-code/styles/themes")).toBe("packages/styles/themes/index.ts");
	});

	it("an import of the repository itself resolves as before", () => {
		expect(resolve("@md-code/utils/text/language")).toBe("packages/utils/text/language.ts");
	});

	it("a package that publishes no such subpath resolves to nothing", () => {
		expect(resolve("@md-code/components/nope")).toBeNull();
	});
});
