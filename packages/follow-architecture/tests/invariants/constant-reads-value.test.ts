import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadArchitecture } from "../../main";
import { checkWhere, rolesAtPath } from "../../entities/location";
import type { FileFacts } from "../../entities/facts";
import { RELATION } from "../../entities/kinds";

// A CONSTANT is a value assembled from other values: `const SHAPES = new Map([[SK.CallExpression, …]])`
// reads `SK.CallExpression` from another module and CALLS `new Map`. The constant role already declares
// that every role may read it ("CONSTANTS ARE READ BY EVERYONE"); the symmetric permission is the point
// of these tests — the OTHER roles must admit `constant` as a reader, or a constant that builds its value
// from a handler-homed module is refused.
//
// The architecture.yaml decides: these tests load the same config the repo lint runs and ask the engine's
// permission core whether `constant` may read a value at a real path whose home declares another role.
const CONFIG = fileURLToPath(new URL("../../../../architecture.yaml", import.meta.url));
const arch = loadArchitecture(CONFIG);
const READ = RELATION.READ;

// `checkWhere` consults `roles` for `{ role }` entries; a constant reader is the whole subject.
const constantFacts = { roles: ["constant"] } as unknown as FileFacts;

// May a `constant` read a value at `rel`, judged by the `role` the path is homed to?
const constantMayRead = (role: string, rel: string): boolean => {
	const read = arch.codeRoles[role]?.actions[READ];
	if (!read?.where) return false;
	return !checkWhere(read.where, rel, arch, constantFacts);
};

// The real case that surfaced the bug: `entities/tree/shapes.ts` assembles SHAPES from `node.ts`
// (SK) and `constants.ts` (K), both homed at the utils-uniqueness node, which declares `handler`.
const NODE_TS = "packages/utils-uniqueness/entities/tree/node.ts";

describe("a constant may read a value from a handler-homed module", () => {
	it("the utils-uniqueness node really homes `handler` at node.ts", () => {
		expect(rolesAtPath(arch, NODE_TS)).toContain("handler");
	});

	it("`handler` admits a `constant` reader", () => {
		expect(constantMayRead("handler", NODE_TS)).toBe(true);
	});
});

describe("the symmetry holds for every role a value may live in", () => {
	// These permissions are role-based (`{ role: constant }`), so the path only has to be a path the
	// role's action is asserted over; the roles list on the facts is what decides.
	it.each(["state", "sharedTypes", "theme"])("`%s` admits a `constant` reader", (role) => {
		expect(constantMayRead(role, "packages/example/value.ts")).toBe(true);
	});
});
