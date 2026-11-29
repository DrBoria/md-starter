import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import { splitAlias, locateAlias, placesOf, expandPattern } from "../../utils/aliases";
import { resolveImport } from "../../utils/imports";
import { buildTree, deepestMatch } from "../../entities/tree";
import { normalizeRule } from "../../rules/normalize";
import { normalizeEntities } from "../../code-entities/entities";
import { matchesWhere } from "../../entities/location";
import { createTsProject, loadSourceFile } from "../../entities/ast";
import { beginNotices, resetNotices } from "../../report/notices";

// ONE alias vocabulary, asked by four consumers: the import resolver, node
// names/children, rule `where`/`ignore` and `location` filters. The cases below
// are the same questions each of them asks, against a fixture package that
// publishes SUBPATHS (`exports`) instead of folders.

const write = (root: string, rel: string, text: string): void => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, text);
};

// A package whose `exports` point at build artifacts, exactly like
// `packages/components`: no root `index.ts`, one public entry per subpath.
const fixture = () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-alias-"));
	write(
		root,
		"packages/components/package.json",
		JSON.stringify({
			name: "@md-code/components",
			exports: {
				"./chip": { types: "./dist/types/atoms/Chip/index.d.ts", import: "./dist/chip.js", default: "./dist/chip.js" },
				"./mono-text": { types: "./dist/types/atoms/MonoText/index.d.ts" },
				"./table": "./dist/types/molecules/Table/index.d.ts",
				// Published, but the source it was built from is gone.
				"./ghost": { types: "./dist/types/atoms/Ghost/index.d.ts" },
			},
		}),
	);
	// `typesVersions` is the second way a package describes a subpath.
	write(
		root,
		"packages/legacy/package.json",
		JSON.stringify({ name: "@md/legacy", typesVersions: { "*": { "*": ["dist/types/*"] } } }),
	);
	const repoFiles = [
		"packages/components/atoms/Chip/index.tsx",
		"packages/components/atoms/MonoText/index.ts",
		"packages/components/molecules/Table/index.tsx",
		"packages/legacy/atoms/Old/index.ts",
		"packages/consumer/index.ts",
	];

	return { root, repoFiles };
};

const aliases = {
	"@md-code/components": "packages/components",
	"@md/legacy": "packages/legacy",
	"@md-code/styles": "packages/styles/index.ts",
};

describe("splitAlias — which alias a specifier names", () => {
	it("splits the alias from the subpath", () => {
		expect(splitAlias(aliases, "@md-code/components/chip")).toEqual({ name: "@md-code/components", rest: "chip" });
		expect(splitAlias(aliases, "@md-code/components")).toEqual({ name: "@md-code/components", rest: "" });
	});

	it("a bare module name names no alias", () => {
		expect(splitAlias(aliases, "react")).toBeNull();
		expect(splitAlias(aliases, "@angular/core")).toBeNull();
	});

	it("the longest alias wins", () => {
		const two = { "@md/x": "packages/x", "@md/x-y": "packages/x-y" };
		expect(splitAlias(two, "@md/x-y/z")?.name).toBe("@md/x-y");
	});
});

describe("locateAlias — where a specifier points", () => {
	it("a bare specifier is the package folder", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md-code/components", "", { repoRoot: root, repoFiles })).toEqual({
			dirs: ["packages/components"],
			files: [],
		});
	});

	it("an ENTRY FILE alias is its folder plus the file itself", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md-code/styles", "", { repoRoot: root, repoFiles })).toEqual({
			dirs: ["packages/styles"],
			files: ["packages/styles/index.ts"],
		});
	});

	it("a subpath goes through `exports`: the `types` path's tail names the source", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md-code/components", "chip", { repoRoot: root, repoFiles })).toEqual({
			dirs: [],
			files: ["packages/components/atoms/Chip/index.tsx"],
		});
		expect(locateAlias(aliases, "@md-code/components", "mono-text", { repoRoot: root, repoFiles })).toEqual({
			dirs: [],
			files: ["packages/components/atoms/MonoText/index.ts"],
		});
	});

	it("a plain string export names the source the same way", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md-code/components", "table", { repoRoot: root, repoFiles })).toEqual({
			dirs: [],
			files: ["packages/components/molecules/Table/index.tsx"],
		});
	});

	it("a `.js`-suffixed subpath is the same subpath", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md-code/components", "chip.js", { repoRoot: root, repoFiles })).toEqual(
			locateAlias(aliases, "@md-code/components", "chip", { repoRoot: root, repoFiles }),
		);
	});

	it("`typesVersions` is read with the same tail rule", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md/legacy", "atoms/Old/index", { repoRoot: root, repoFiles })).toEqual({
			dirs: [],
			files: ["packages/legacy/atoms/Old/index.ts"],
		});
	});

	it("a subpath the package does not publish is a folder under the alias target", () => {
		const { root, repoFiles } = fixture();
		expect(locateAlias(aliases, "@md-code/components", "nope", { repoRoot: root, repoFiles })).toEqual({
			dirs: ["packages/components/nope"],
			files: [],
		});
	});

	it("a published subpath whose source is gone says so once, and reads as a folder", () => {
		const { root, repoFiles } = fixture();
		resetNotices();
		const reading = beginNotices();
		expect(locateAlias(aliases, "@md-code/components", "ghost", { repoRoot: root, repoFiles })).toEqual({
			dirs: ["packages/components/ghost"],
			files: [],
		});
		const lines = reading.end();
		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain("@md-code/components/ghost");
		expect(lines[0]).toContain("no scanned file mirrors");
		locateAlias(aliases, "@md-code/components", "ghost", { repoRoot: root, repoFiles });
		expect(reading.lines).toHaveLength(1);
		resetNotices();
	});

	it("without the scanned set only the folder reading is available", () => {
		expect(locateAlias(aliases, "@md-code/components", "chip")).toEqual({
			dirs: ["packages/components/chip"],
			files: [],
		});
	});
});

describe("expandPattern — a config glob with its alias expanded", () => {
	it("a plain path is the caller's own", () => {
		expect(expandPattern(aliases, "apps/backend/**")).toBe("apps/backend/**");
	});

	it("an alias glob becomes the package's folder", () => {
		expect(expandPattern(aliases, "@md-code/components/**")).toBe("packages/components/**");
		expect(expandPattern(aliases, "@md-code/styles/themes/**")).toBe("packages/styles/themes/**");
	});

	it("`@pkg/*` lists the package's public sources when the run has a scanned set", () => {
		const { root, repoFiles } = fixture();
		const places = placesOf(aliases, "@md-code/components/*", { repoRoot: root, repoFiles });
		expect(places).toEqual([
			"packages/components/atoms/Chip/index.tsx",
			"packages/components/atoms/MonoText/index.ts",
			"packages/components/molecules/Table/index.tsx",
		]);
		expect(expandPattern(aliases, "@md-code/components/*", { repoRoot: root, repoFiles })).toBe(
			"{packages/components/atoms/Chip/index.tsx,packages/components/atoms/MonoText/index.ts,packages/components/molecules/Table/index.tsx}",
		);
	});

	it("a trailing `/` is a prefix, so it survives the expansion", () => {
		expect(expandPattern(aliases, "@md-code/components/")).toBe("packages/components/");
		expect(expandPattern(aliases, "@md-code/styles/themes/")).toBe("packages/styles/themes/");
	});

	it("a prefix names the folder, never the alias's entry file", () => {
		expect(expandPattern(aliases, "@md-code/styles/")).toBe("packages/styles/");
	});

	it("an unknown `@` specifier is a config error, not silence", () => {
		expect(() => expandPattern(aliases, "@nope/x/**")).toThrow(/names no alias/);
	});
});

describe("nodes: a name or child that is an alias specifier", () => {
	const tree = () =>
		buildTree(
			[
				{ slug: "packages", name: "packages" },
				{ slug: "components", name: "@md-code/components", parent: "packages", children: ["atoms"] },
			],
			aliases,
		);

	it("an aliased node sits at the package folder", () => {
		const nodes = tree();
		expect(nodes.bySlug.components.path).toBe("packages/components");
		expect(deepestMatch("packages/components/atoms/Chip/index.tsx", { nodes, entities: {}, rules: [] }).node.slug).toBe(
			"components",
		);
	});

	it("an aliased child is written relative to the node's folder", () => {
		const t = buildTree([{ slug: "packages", name: "packages", children: ["@md-code/styles"] }], aliases);
		expect(t.bySlug.packages.children.map((c) => c.name)).toEqual(["styles"]);
		expect(t.bySlug.packages.children[0].folder).toBe(true);
	});

	it("a child outside its node's folder is a config error", () => {
		expect(() =>
			buildTree([{ slug: "apps", name: "apps", children: ["@md-code/styles"] }], aliases),
		).toThrow(/outside the node's own folder/);
	});

	it("an unknown alias is a config error", () => {
		expect(() => buildTree([{ slug: "x", name: "@nope/x" }], aliases)).toThrow(/names no alias/);
	});
});

describe("rules: `where` and `location` filters through the alias map", () => {
	const arch = () => ({ nodes: buildTree([{ slug: "packages", name: "packages" }]), entities: {}, rules: [] });

	it("`where` glob", () => {
		const rule = normalizeRule({ id: "x", where: "@md-code/components/**" }, null, aliases);
		expect(rule.where[0]).toEqual({ type: "glob", glob: "packages/components/**" });
		expect(matchesWhere(rule.where[0], "packages/components/atoms/Chip/index.tsx", arch(), null)).toBe(true);
		expect(matchesWhere(rule.where[0], "packages/sections/index.tsx", arch(), null)).toBe(false);
	});

	it("`ignore` glob", () => {
		const rule = normalizeRule({ id: "x", ignore: "@md-code/styles/themes/colors.ts" }, null, aliases);
		expect(rule.ignore[0]).toEqual({ type: "glob", glob: "packages/styles/themes/colors.ts" });
	});

	it("`location.path.matches` in a rule's `infer`", () => {
		const rule = normalizeRule(
			{ id: "x", infer: [{ location: { path: { matches: "@md-code/components/**" } } }] },
			null,
			aliases,
		);
		expect(rule.infer[0]).toEqual({ location: { path: { matches: "packages/components/**" } } });
	});

	it("`location.path.in` in an entity's `infer`", () => {
		const entities = normalizeEntities(
			[{ slug: "token", infer: [{ location: { path: { in: ["@md-code/styles/themes/tokens/base/colors.ts"] } } }] }],
			aliases,
		);
		expect(entities.token.infer[0]).toEqual({
			location: { path: { in: ["packages/styles/themes/tokens/base/colors.ts"] } },
		});
	});

	it("a filter VALUE that starts with `@` is not a place and is left alone", () => {
		const rule = normalizeRule(
			{ id: "x", infer: [{ imports: { any: { source: { equals: "@angular/core" } } } }] },
			null,
			aliases,
		);
		expect(rule.infer[0]).toEqual({ imports: { any: { source: { equals: "@angular/core" } } } });
	});
});

describe("resolver: an import of a published subpath", () => {
	it("resolves through `exports` to the source file", () => {
		const { root, repoFiles } = fixture();
		write(root, "packages/consumer/index.ts", 'import { Chip } from "@md-code/components/chip";\n');
		const project = createTsProject({ repoRoot: root, aliases });
		const sf = loadSourceFile(project, path.join(root, "packages/consumer/index.ts"), 'import { Chip } from "@md-code/components/chip";\n');
		expect(resolveImport(sf, "@md-code/components/chip", { repoRoot: root, aliases, repoFiles })).toBe(
			"packages/components/atoms/Chip/index.tsx",
		);
	});

	it("a subpath the package does not publish resolves to nothing", () => {
		const { root, repoFiles } = fixture();
		const project = createTsProject({ repoRoot: root, aliases });
		const sf = loadSourceFile(project, path.join(root, "packages/consumer/index.ts"), 'import x from "@md-code/components/nope";\n');
		expect(resolveImport(sf, "@md-code/components/nope", { repoRoot: root, aliases, repoFiles })).toBeNull();
	});
});
