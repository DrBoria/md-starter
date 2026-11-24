import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadArchitecture } from "../../main";
import { checkWhere, entitiesAtPath } from "../../entities/location";
import type { FileFacts } from "../../entities/facts";
import { RELATION } from "../../entities/kinds";

// A CONSTANT is a value assembled from other values: `const SHAPES = new Map([[SK.CallExpression, …]])`
// reads `SK.CallExpression` from another module and CALLS `new Map`. The constant entity already declares
// that every entity may read it ("CONSTANTS ARE READ BY EVERYONE"); the symmetric permission is the point
// of these tests — the OTHER entities must admit `constant` as a reader, or a constant that builds its value
// from a handler-homed module is refused.
//
// The architecture.yaml decides: these tests load the same config the repo lint runs and ask the engine's
// permission core whether `constant` may read a value at a real path whose home declares another entity.
const CONFIG = fileURLToPath(new URL("../../../../architecture.yaml", import.meta.url));
const arch = loadArchitecture(CONFIG);
const READ = RELATION.READ;

// `checkWhere` consults `entities` for `{ entity }` entries; a constant reader is the whole subject.
const constantFacts = { entities: ["constant"] } as unknown as FileFacts;

// May a `constant` read a value at `rel`, judged by the `entity` the path is homed to?
const constantMayRead = (entity: string, rel: string): boolean => {
	const read = arch.entities[entity]?.actions[READ];
	if (!read?.where) return false;
	return !checkWhere(read.where, rel, arch, constantFacts);
};

// The real case that surfaced the bug: `entities/tree/shapes.ts` assembles SHAPES from `node.ts`
// (SK) and `constants.ts` (K), both homed at the utils-uniqueness node, which declares `handler`.
const NODE_TS = "packages/utils-uniqueness/entities/tree/node.ts";

describe("a constant may read a value from a handler-homed module", () => {
	it("the utils-uniqueness node really homes `handler` at node.ts", () => {
		expect(entitiesAtPath(arch, NODE_TS)).toContain("handler");
	});

	it("`handler` admits a `constant` reader", () => {
		expect(constantMayRead("handler", NODE_TS)).toBe(true);
	});
});

describe("the symmetry holds for every entity a value may live in", () => {
	// These permissions are entity-based (`{ entity: constant }`), so the path only has to be a path the
	// entity's action is asserted over; the entities list on the facts is what decides.
	it.each(["state", "sharedTypes", "theme"])("`%s` admits a `constant` reader", (entity) => {
		expect(constantMayRead(entity, "packages/example/value.ts")).toBe(true);
	});
});
