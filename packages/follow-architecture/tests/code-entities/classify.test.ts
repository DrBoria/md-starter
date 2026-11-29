import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
import { classifyEntities } from "../../code-entities/classify";

const fnKinds = [
	"FunctionDeclaration",
	"FunctionExpression",
	"ArrowFunction",
	"MethodDeclaration",
	"GetAccessor",
	"SetAccessor",
];

// Mirrors the md-prettify entity definitions (declaration order = priority).
const entities = {
	storeModel: {
		infer: [
			{ kind: { own: { is: { equals: "VariableDeclaration" } } } },
			{ kind: { initializer: { is: { in: ["CallExpression", "NewExpression"] }, origin: { equals: "t.model" } } } },
		],
	},
	factory: {
		infer: [
			{ kind: { own: { is: { in: fnKinds } } } },
			{
				returns: {
					any: { exprKind: { equals: "ObjectLiteralExpression" }, members: { any: { isFunction: { equals: true } } } },
				},
			},
		],
	},
	pureFunction: {
		infer: [
			{ kind: { own: { is: { in: fnKinds } } } },
			{ calls: { length: { equals: 0 } } },
			{ assignments: { none: { local: { equals: true } } } },
		],
	},
	orchestrator: {
		infer: [{ kind: { own: { is: { in: fnKinds } } } }, { calls: { length: { gt: 0 } } }],
	},
};

// Real candidates always carry these list facts (ast.js collects them even
// when empty), so the fixtures mirror that.
const fn = (name, extra = {}) => ({
	kind: { own: { is: "ArrowFunction" } },
	name,
	line: 1,
	returns: [],
	calls: [],
	assignments: [],
	...extra,
});

describe("classifyEntities", () => {
	it("classifies a store model variable", () => {
		const { present, candidates } = classifyEntities(
			[
				{
					kind: { own: { is: "VariableDeclaration" }, initializer: { is: "CallExpression", origin: "t.model" } },
					name: "documentStore",
					line: 1,
				},
			],
			entities,
		);
		expect(present).toEqual(["storeModel"]);
		expect(candidates[0].entity).toBe("storeModel");
	});

	it("classifies a factory (returns object literal with methods)", () => {
		const { present } = classifyEntities(
			[
				fn("createPrettyModel", {
					returns: [
						{
							kind: "ExpressionBody",
							exprKind: "ObjectLiteralExpression",
							members: [{ name: "run", isFunction: true }],
						},
					],
					calls: [{ action: "x" }],
				}),
			],
			entities,
		);
		expect(present).toEqual(["factory"]);
	});

	it("factory wins over orchestrator for a function that returns an object AND calls", () => {
		const c = fn("createActions", {
			returns: [
				{ kind: "ExpressionBody", exprKind: "ObjectLiteralExpression", members: [{ name: "run", isFunction: true }] },
			],
			calls: [{ action: "makeThing" }],
			assignments: [],
		});
		const { candidates } = classifyEntities([c], entities);
		expect(candidates[0].entity).toBe("factory");
	});

	it("classifies a pure function (zero calls, no local assignments)", () => {
		const { present } = classifyEntities([fn("toOffset", { calls: [], assignments: [{ local: false }] })], entities);
		expect(present).toEqual(["pureFunction"]);
	});

	it("does NOT classify a function with local assignments as pure", () => {
		const { candidates } = classifyEntities(
			[fn("withAssign", { calls: [], assignments: [{ local: true }] })],
			entities,
		);
		// No calls either → not an orchestrator either; unclassified.
		expect(candidates[0].entity).toBeNull();
	});

	it("classifies an orchestrator (≥1 call, no object return)", () => {
		const { present } = classifyEntities(
			[fn("copyWithSubstitutions", { calls: [{ action: "a" }, { action: "b" }], assignments: [{ local: true }] })],
			entities,
		);
		expect(present).toEqual(["orchestrator"]);
	});

	it("first matching entity in declaration order wins", () => {
		// Matches both factory (object return) and pureFunction? No — pure needs
		// zero calls; give it a call so only factory + orchestrator match.
		const c = fn("dual", {
			returns: [
				{ kind: "ReturnStatement", exprKind: "ObjectLiteralExpression", members: [{ name: "run", isFunction: true }] },
			],
			calls: [{ action: "x" }],
			assignments: [],
		});
		const { candidates } = classifyEntities([c], entities);
		expect(candidates[0].entity).toBe("factory");
	});

	it("unclassifiable candidates get entity null and are excluded from present", () => {
		const { present, candidates } = classifyEntities(
			[fn("mystery", { calls: [], assignments: [{ local: true }] })],
			entities,
		);
		expect(present).toEqual([]);
		expect(candidates[0].entity).toBeNull();
	});

	it("keeps function and variable entities separate (no more kind-split maps)", () => {
		const { entityCtx } = classifyEntities(
			[
				{
					kind: { own: { is: "VariableDeclaration" }, initializer: { is: "CallExpression", origin: "t.model" } },
					name: "store",
					line: 1,
				},
				fn("runThing", { calls: [{ action: "x" }] }),
			],
			entities,
		);
		expect(entityCtx.candidates.find((c) => c.kind.own.is === "VariableDeclaration").entity).toBe("storeModel");
		expect(entityCtx.candidates.find((c) => c.kind.own.is === "ArrowFunction").entity).toBe("orchestrator");
		expect(entityCtx.present).toEqual(["storeModel", "orchestrator"]);
	});

	it("entities without infer are skipped", () => {
		const withNoInfer = { ...entities, noInfer: {} };
		const { present } = classifyEntities([fn("x", { calls: [] })], withNoInfer);
		expect(present).toEqual(["pureFunction"]);
	});

	it("classifies a .actions() method as an action but not the bag callback", () => {
		// Mirrors the md-prettify `action` entity: a function that WRITES into state it
		// was handed, and whose parent is not the `.actions()` call itself.
		const withAction = {
			action: {
				infer: [
					{ kind: { own: { is: { in: fnKinds } } } },
					{ assignments: { length: { gt: 0 } } },
					{ kind: { parent: { is: { notIn: ["CallExpression"] } } } },
				],
			},
			...entities,
		};
		const write = [{ line: 2, target: "self.x", value: "self", param: true, relation: "assign" }];
		const actionMethod = fn("toggleLine", {
			assignments: write,
			kind: { own: { is: "MethodDeclaration" }, parent: { is: "ObjectLiteralExpression" } },
		});
		const bagCallback = fn(null, {
			assignments: [],
			kind: { own: { is: "ArrowFunction" }, parent: { is: "CallExpression" } },
		});
		const { candidates } = classifyEntities([bagCallback, actionMethod], withAction);
		expect(candidates.find((c) => c.name === "toggleLine").entity).toBe("action");
		// The callback that RETURNS the bag is not an action.
		expect(candidates.find((c) => c.name === null).entity).not.toBe("action");
	});
});

describe("classifyEntities — an entity may be recognised by what the FILE depends on", () => {
	// "Host adapter, not a helper" is a property of the dependency, not of the
	// folder: the same function is glue wherever it sits, so a misplaced one is
	// still classified (and therefore still reported) instead of being ignored.
	const entities = {
		extensionCode: {
			infer: [
				{ kind: { own: { is: { in: fnKinds } } } },
				{ file: { imports: { any: { source: { in: ["vscode", "webstorm"] } } } } },
			],
		},
		pureFunction: { infer: [{ kind: { own: { is: { in: fnKinds } } } }] },
	};
	const hostFile = {
		imports: [{ source: "vscode", named: [], line: 1, resolved: null }],
		path: { dir: "packages/vscode-extension" },
	};
	const plainFile = {
		imports: [{ source: "path", named: [], line: 1, resolved: null }],
		path: { dir: "packages/utils" },
	};

	it("picks the entity whose file filter matches the file", () => {
		const { candidates } = classifyEntities([fn("activate", { file: hostFile })], entities);
		expect(candidates[0].entity).toBe("extensionCode");
	});

	it("falls through to the generic entity when the file does not touch the host", () => {
		const { candidates } = classifyEntities([fn("capitalise", { file: plainFile })], entities);
		expect(candidates[0].entity).toBe("pureFunction");
	});

	it("sees the whole file fact set, not a hand-picked field", () => {
		const archEntities = {
			inHostDir: { infer: [{ file: { path: { dir: { equals: "packages/vscode-extension" } } } }] },
		};
		const { candidates } = classifyEntities([fn("anything", { file: hostFile })], archEntities);
		expect(candidates[0].entity).toBe("inHostDir");
	});
});

describe("classifyEntities — the FILE is a subject of its own, a piece is asked about itself", () => {
	// A mount is a property of the file: the `const`s beside the render, the
	// comments, the callbacks are not the mount, and a comment inside a barrel is
	// not the barrel. `imports`/`exports` therefore answer for the MODULE, one entry
	// per entity, and never for a declaration that happens to live in the same file.
	const entities = {
		providerMount: { infer: [{ imports: { any: { source: { equals: "styled-components" } } } }] },
		barrel: { infer: [{ exports: { length: { gt: 0 } } }] },
		plainConst: { infer: [{ kind: { own: { is: { equals: "VariableDeclaration" } } } }] },
	};
	const mountFile = {
		kind: { own: { is: "SourceFile" }, descendants: [] },
		imports: [{ source: "styled-components", named: [], imported: [], line: 1 }],
		exports: [],
		path: { dir: "src", name: "main" },
	};

	it("adds the module's entity beside the pieces, which keep their own", () => {
		const constDecl = { kind: { own: { is: "VariableDeclaration" } }, name: "node", line: 8 };
		const { present, candidates } = classifyEntities([constDecl], entities, undefined, mountFile);

		expect(candidates[0].entity).toBe("plainConst");
		expect(present).toContain("providerMount");
	});

	it("never lets a piece answer with the file's imports", () => {
		const { candidates } = classifyEntities([fn("mount"), fn("other")], entities, undefined, mountFile);

		expect(candidates.map((c) => c.entity)).not.toContain("providerMount");
	});

	it("names the module's entity once, however many pieces the file holds", () => {
		const pieces = [fn("a"), fn("b"), fn("c")];
		const { present } = classifyEntities(pieces, entities, undefined, mountFile);

		expect(present.filter((e) => e === "providerMount")).toEqual(["providerMount"]);
	});

	it("does not turn a comment into the entity its file is", () => {
		const barrelFile = { ...mountFile, imports: [], exports: [{ form: "equals", line: 1 }] };
		const comment = { kind: { own: { is: "SingleLineCommentTrivia" } }, name: null, line: 3 };
		const { present, candidates } = classifyEntities([comment], entities, undefined, barrelFile);

		expect(candidates[0].entity).toBeNull();
		expect(present).toEqual(["barrel"]);
	});

	it("asks no file question when the engine hands it no file facts", () => {
		const { present } = classifyEntities([fn("a")], entities, undefined, null);

		expect(present).toEqual([]);
	});
});
