import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
import { enrichWithEntities, entityOfTarget } from "../../code-entities/connector";
import { entitiesAtPath } from "../../entities/location";
import { buildTree } from "../../entities/tree";
import { normalizeEntities } from "../../code-entities/entities";

describe("entityOfTarget", () => {
	const toMap = (cands) => new Map(cands.filter((c) => c.name && c.entity).map((c) => [c.name, c]));

	it("resolves a bare call by its action", () => {
		const map = toMap([{ name: "makeThing", entity: "factory" }]);
		expect(entityOfTarget({ action: "makeThing", origin: "makeThing" }, map)).toBe("factory");
	});

	it("resolves a member call (obj.method) by the bare member name", () => {
		const map = toMap([{ name: "toggleLine", entity: "action" }]);
		expect(entityOfTarget({ action: "toggleLine", origin: "self" }, map)).toBe("action");
	});

	it("falls back to the origin when the action is not a known candidate", () => {
		const map = toMap([{ name: "makeThing", entity: "factory" }]);
		expect(entityOfTarget({ action: "run", origin: "makeThing" }, map)).toBe("factory");
	});

	it("returns null when no candidate matches", () => {
		const map = toMap([{ name: "toggleLine", entity: "action" }]);
		expect(entityOfTarget({ action: "other", origin: "self" }, map)).toBeNull();
	});
});

// A call resolved into another file carries a `target` LOCATION; the entity is
// whatever the architecture declares there. No separate resolver, no parsing
// of the other file — the same `location` relation `allowedFrom` uses.
describe('entitiesAtPath — the ONE answer to "which entity is declared here"', () => {
	const arch = {
		nodes: buildTree([
			{ slug: "root", name: ".", children: ["src"] },
			{ slug: "src", name: "src", parent: "root", children: ["{kebab-case}"] },
			{ slug: "feature", name: "{kebab-case}", parent: "src", children: ["actions", "store.ts"] },
			{ slug: "actions", name: "actions", parent: "feature", entity: "action" },
			{ slug: "store", name: "store.ts", parent: "feature", entity: "storeModel" },
		]),
		// An entity's home is the node that declares it in its children — the entity
		// itself says nothing about folders.
		entities: {
			action: {},
			storeModel: {},
		},
	};

	it("reads the entity whose home covers the path", () => {
		expect(entitiesAtPath(arch, "src/feature/actions/reveal.ts")).toEqual(["action"]);
	});

	it("reads the entity of a file a node names exactly", () => {
		expect(entitiesAtPath(arch, "src/feature/store.ts")).toEqual(["storeModel"]);
	});

	it("answers nothing where no entity is declared", () => {
		expect(entitiesAtPath(arch, "src/feature/other.ts")).toEqual([]);
		expect(entitiesAtPath(arch, "lib/whatever.ts")).toEqual([]);
		expect(entitiesAtPath(arch, null)).toEqual([]);
	});
});

describe("enrichWithEntities", () => {
	it("resolves targetEntity for a call into another file through its location", () => {
		const arch = {
			entities: {
				action: {},
				orchestrator: { infer: [{ calls: { any: { target: { location: { node: "actions" } } } } }] },
			},
			nodes: buildTree([
				{ slug: "root", name: ".", children: ["src"] },
				{ slug: "src", name: "src", parent: "root", children: ["{kebab-case}"] },
				{ slug: "feature", name: "{kebab-case}", parent: "src", children: ["actions"] },
				{ slug: "actions", name: "actions", parent: "feature", entity: "action" },
			]),
		};
		const candidates = [
			{
				kind: { own: { is: "FunctionDeclaration" } },
				name: "loadDocument",
				line: 1,
				calls: [
					{ action: "reveal", origin: "reveal", target: { path: "src/feature/actions/reveal.ts", name: "reveal" } },
				],
			},
		];
		const enriched = enrichWithEntities(candidates, arch.entities, arch);
		expect(enriched[0].calls[0].targetEntity).toBe("action");
		expect(enriched[0].entity).toBe("orchestrator");
	});

	it("tags call targets with the resolved entity of the callee", () => {
		const entities = {
			action: { infer: [{ kind: { own: { is: { equals: "MethodDeclaration" } } } }] },
			orchestrator: { infer: [{ kind: { own: { is: { equals: "ArrowFunction" } } }, calls: { length: { gt: 0 } } }] },
		};
		const candidates = [
			{
				kind: { own: { is: "MethodDeclaration" } },
				name: "toggleLine",
				line: 1,
				calls: [],
				returns: [],
				assignments: [],
			},
			{
				kind: { own: { is: "ArrowFunction" } },
				name: "run",
				line: 2,
				calls: [{ action: "toggleLine", origin: "self" }],
				returns: [],
				assignments: [],
			},
		];
		const enriched = enrichWithEntities(candidates, entities);
		const run = enriched.find((c) => c.name === "run");
		expect(run.entity).toBe("orchestrator");
		expect(run.calls[0].targetEntity).toBe("action");
	});
});

// Entities compose by naming each other (`infer: ["base"]`), which is the same
// mechanism classification already uses — no `extend` keyword, no second list.
describe("entity references", () => {
	it("an entity can be defined as another entity plus a narrowing filter", () => {
		const entities = normalizeEntities([{ slug: "base" }, { slug: "narrow", infer: ["base", { lines: { gt: 5 } }] }]);
		expect(entities.narrow.infer).toEqual([{ entity: { equals: "base" } }, { lines: { gt: 5 } }]);
	});
});
