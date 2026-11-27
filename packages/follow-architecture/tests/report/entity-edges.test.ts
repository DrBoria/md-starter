import { describe, it, expect } from "vitest";
import { buildAccessGraph } from "../../report/user-report/data/graph";
import type { Arch, Entities } from "../../entities/architecture";

// The Code Entities graph must be the SAME edge set the folder graph builds, seen
// entity-to-entity. A rule that names a NODE used to be dropped (`entry.type !==
// "entity"`) — these tests pin the projection that fixes it, and pin that
// entity-typed rules are unchanged.

const node = (slug: string, path: string, fileCount = 1) => ({
	slug,
	name: path.split("/").pop(),
	paths: [path],
	fileCount,
	parents: [],
});

const nodes = [
	node("feature", "apps/backend/{kebab-case}"),
	node("actions", "apps/backend/{kebab-case}/actions"),
	node("actionsAlt", "apps/backend/{kebab-case}/secondary"),
	node("store", "apps/backend/{kebab-case}/store.ts"),
	node("test", "apps/backend/test"),
];

// Where an entity lives is the TREE's business: a node child declares `entity:`.
const treeOf = (homes: Record<string, string[]>, nodeList: ReturnType<typeof node>[]) => ({
	entityHomes: Object.fromEntries(
		Object.entries(homes).map(([entity, slugs]) => [
			entity,
			slugs.map((slug) => {
				const path = nodeList.find((n) => n.slug === slug)?.paths[0] ?? "";
				return { template: /\.[A-Za-z0-9]+$/.test(path) ? path : `${path}/**`, node: slug };
			}),
		]),
	),
});

const where = (...entries: Record<string, unknown>[]) => ({ type: "x", where: entries.map((e) => ({ ...e })) });
const entityWhere = (slug: string) => ({ type: "entity", entity: slug });
const nodeWhere = (slug: string) => ({ type: "node", node: slug });

const homes = { storeModel: ["store"], action: ["actions", "actionsAlt"], testHelper: ["test"] };

const graphOf = (entities: Entities) =>
	buildAccessGraph({
		arch: { nodes: treeOf(homes, nodes), entities } as unknown as Arch,
		nodes,
		findings: [],
	} as unknown as Parameters<typeof buildAccessGraph>[0]);

// The entity edges a folder edge set projects to: the entity a rule names outright,
// else the entities that LIVE in the folder the action leaves.
const projected = (edges: ReturnType<typeof graphOf>["edges"], kind: string, target: string): string[] => {
	const seen = new Set<string>();
	for (const e of edges.filter((x) => x.kind === kind && x.target === target)) {
		for (const entity of e.actorEntity ? [e.actorEntity] : (e.actorEntities ?? [])) seen.add(entity);
	}
	return [...seen].sort();
};

describe("entity graph projects the folder edge set", () => {
	it("draws an entity arrow for a node-typed rule, through the entities that live in that node", () => {
		const g = graphOf({ storeModel: { actions: { import: where(nodeWhere("test")) } }, testHelper: {} });

		// the folder graph already drew it …
		expect(g.edges.some((e) => e.kind === "import" && e.from === "store" && e.to === "test")).toBe(true);

		// … and the entity graph must not lose it
		const intoStoreModel = g.entityEdges.filter((e) => e.kind === "import" && e.to === "storeModel");
		expect(intoStoreModel.map((e) => e.from)).toEqual(["testHelper"]);
	});

	it("matches the folder edges' projection exactly", () => {
		const g = graphOf({
			storeModel: { actions: { import: where(nodeWhere("test"), entityWhere("action")) } },
			action: {},
			testHelper: {},
		});
		const expected = projected(g.edges, "import", "storeModel");
		const actual = g.entityEdges
			.filter((e) => e.kind === "import" && e.to === "storeModel")
			.map((e) => e.from)
			.sort();
		expect(actual).toEqual(expected);
		expect(expected).toEqual(["action", "testHelper"]);
	});

	it("keeps entity-typed rules exactly as before", () => {
		const g = graphOf({ storeModel: { actions: { import: where(entityWhere("action")) } }, action: {} });
		const edges = g.entityEdges.filter((e) => e.kind === "import");
		expect(edges).toHaveLength(1);
		expect(edges[0]).toMatchObject({
			from: "action",
			to: "storeModel",
			actor: "action",
			actorEntity: "action",
			target: "storeModel",
			same: false,
		});
	});

	it("leaves an entity with no rules empty (the screen then shows its note)", () => {
		const g = graphOf({
			storeModel: { actions: { import: where(entityWhere("action")) } },
			action: {},
			orphan: { name: "orphan" },
		});
		expect(g.entityEdges.some((e) => e.from === "orphan" || e.to === "orphan")).toBe(false);
		// the box still exists — only its arrows are absent
		expect(g.entityNodes.some((n) => n.slug === "orphan")).toBe(true);
	});

	it("dedupes a rule named in both forms to one arrow per (kind, fromEntity, toEntity)", () => {
		const g = graphOf({
			storeModel: { actions: { import: where(entityWhere("action"), nodeWhere("actionsAlt")) } },
			action: {},
		});
		const intoStoreModel = g.entityEdges.filter((e) => e.kind === "import" && e.to === "storeModel");
		// `action` lives in two folders; the folder graph draws two arrows, the
		// entity graph collapses them to the single rule they are
		expect(g.edges.filter((e) => e.kind === "import" && e.target === "storeModel").length).toBe(2);
		expect(intoStoreModel.map((e) => e.from)).toEqual(["action"]);
	});
});

describe("a where-less entity still acts in the entity graph", () => {
	it("draws the actor box with an arrow to the entity it names, and invents no folder", () => {
		// `wanderer` has no home in the tree, but a rule on storeModel names it as
		// the importer. The folder graph cannot draw it (no folder to attach to),
		// and must not invent one; the entity graph attaches the arrow to the
		// where-less actor box instead.
		const g = graphOf({ storeModel: { actions: { import: where(entityWhere("wanderer")) } }, wanderer: {} });

		// no folder is invented — the folder graph stays empty, and the rule is
		// reported as unplaceable rather than guessed
		expect(g.edges).toEqual([]);
		expect(g.unplaceable).toHaveLength(1);
		expect(g.unplaceable[0]).toMatchObject({ kind: "import", targetEntity: "storeModel" });

		// the entity graph draws the rule as actor → target
		const edge = g.entityEdges.find((e) => e.kind === "import" && e.from === "wanderer" && e.to === "storeModel");
		expect(edge).toMatchObject({
			kind: "import",
			from: "wanderer",
			to: "storeModel",
			actor: "wanderer",
			actorEntity: "wanderer",
			target: "storeModel",
			same: false,
			via: "entity wanderer",
		});

		// the where-less actor has a box, drawn with no paths and an honest note
		const box = g.entityNodes.find((n) => n.slug === "wanderer");
		expect(box.paths).toEqual([]);
		expect(box.note).toMatch(/no home/);
	});
});
