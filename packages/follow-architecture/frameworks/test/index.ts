"use strict";

// Tests: what a file written for a test runner is.
//
// The engine sees `describe(...)`, `it(...)`, `expect(...)` as calls like any
// other; this facet reads them as a test file's facts, so an entity can be
// inferred from what the file DOES rather than from where it happens to live:
//
//   runner     the module the test API was imported from (`vitest` → "vitest",
//              `@jest/globals` → "jest")
//   cases      `it`/`test` calls — the tests themselves
//   asserts    `expect` calls
//   hooks      the `before*`/`after*` hooks the file installs, by name
//   snapshots  `toMatchSnapshot`/`toMatchInlineSnapshot` calls
//   mocks      `vi.*`/`jest.*` mock calls
//
// A TYPE-only import is a TypeScript reading, not a test: `import type { Mock }
// from "vitest"` — or a `type` specifier — brings no runtime, so a file that only
// borrows a test type stays a plain module.
//
// The facts are the FILE's: a test file is a test file in every piece it declares,
// the same way the vue and angular gates attach their base to every candidate. The
// namespace is written through `attach`, so a component reading already on the
// candidate (a `.tsx` test that renders) keeps its id and its jsx — the test facts
// sit beside it instead of replacing them.

import { Node, type CallExpression, type ImportDeclaration, type SourceFile } from "ts-morph";
import { SK } from "@md-code/follow-architecture/entities/ast/tree";
import { lastMemberName, leftmostOrigin } from "@md-code/follow-architecture/entities/ast/properties";
import { attach, type FacetContext } from "@md-code/follow-architecture/frameworks/facet";
import type { Candidate, TestFacts } from "@md-code/follow-architecture/entities/facts";

const id = "test";

// The modules a test runtime is imported FROM, and the id the fact carries. A
// reader's vocabulary, not the engine's: another runner is one entry here.
const RUNNERS = new Map([
	["vitest", "vitest"],
	["@jest/globals", "jest"],
]);

// Does the import bring a VALUE binding? A `type`-only declaration, or one whose
// every named specifier is `type`, is the type checker's business only.
const hasValueBinding = (declaration: ImportDeclaration): boolean => {
	if (declaration.isTypeOnly()) return false;
	const named = declaration.getNamedImports();
	if (named.length === 0) return true;

	return named.some((specifier) => !specifier.isTypeOnly());
};

const runnerOf = (sf: SourceFile): string | null => {
	for (const declaration of sf.getImportDeclarations()) {
		const runner = RUNNERS.get(declaration.getModuleSpecifierValue());
		if (runner && hasValueBinding(declaration)) return runner;
	}

	return null;
};

// The call NAMES a test file is written with — the runners' own vocabulary, so it
// lives here rather than in the engine. A name is read as its chain's ROOT
// (`it.each(…)` is a case, `expect(x).toMatchSnapshot()` is an assertion), and the
// terminal member is kept for the matchers.
const CASES = new Set(["it", "test"]);
const ASSERTS = new Set(["expect"]);
const HOOKS = new Set(["beforeAll", "beforeEach", "afterAll", "afterEach"]);
const SNAPSHOTS = new Set(["toMatchSnapshot", "toMatchInlineSnapshot"]);
const MOCKS = new Set([
	"mock",
	"doMock",
	"unmock",
	"doUnmock",
	"fn",
	"spyOn",
	"stubGlobal",
	"mocked",
	"importActual",
	"importMock",
]);
const MOCK_ROOTS = new Set(["vi", "jest"]);

// A chain is ONE call. `expect(x).toBe(y)` is a single assertion and its inner
// `expect(x)` is where that assertion begins — counting both would double every
// number the reader reports, so a call that is a chain's first link is skipped and
// the outermost call speaks for it.
const isChainStart = (call: CallExpression): boolean => {
	const parent = call.getParent();
	if (!parent) return false;
	if (Node.isPropertyAccessExpression(parent) || Node.isElementAccessExpression(parent))
		return parent.getExpression() === call;
	if (Node.isCallExpression(parent)) return parent.getExpression() === call;
	if (Node.isTaggedTemplateExpression(parent)) return parent.getTag() === call;

	return false;
};

const rootOf = (expr: Node): string | null => {
	const origin = leftmostOrigin(expr);

	return origin ? origin.split(".")[0] : null;
};

type Counts = { cases: number; asserts: number; snapshots: number; mocks: number };

// One call, one bucket — the bucket its root names (`vi.mock` is a mock, `it` a
// case, `expect` an assertion). A chain speaks once: the outermost call is counted,
// the inner `expect(x)` is the same assertion beginning.
const tally = (target: Node, counts: Counts, hooks: Set<string>): void => {
	const root = rootOf(target);
	const member = lastMemberName(target);
	if (!root) return;
	if (CASES.has(root)) counts.cases += 1;
	if (HOOKS.has(root)) hooks.add(root);
	if (MOCK_ROOTS.has(root) && member !== null && MOCKS.has(member)) counts.mocks += 1;
	if (!ASSERTS.has(root)) return;
	// A snapshot match IS an assertion — counted as both, because the two questions
	// a rule asks ("is anything asserted here?" and "does this file pin output?")
	// have different answers.
	counts.asserts += 1;
	if (member !== null && SNAPSHOTS.has(member)) counts.snapshots += 1;
};

// What the file's calls say: one walk over the calls it makes.
const countsOf = (sf: SourceFile): TestFacts => {
	const counts: Counts = { cases: 0, asserts: 0, snapshots: 0, mocks: 0 };
	const hooks = new Set<string>();
	for (const call of sf.getDescendantsOfKind(SK.CallExpression)) {
		if (!isChainStart(call)) tally(call.getExpression(), counts, hooks);
	}

	return { ...counts, hooks: [...hooks] };
};

// The file's test facts — or nothing at all. A file with no test runtime and no
// test call is not a test file, so it gets no `framework.test` (an absent fact is
// never a false one).
const testFactsOf = (sf: SourceFile): TestFacts | null => {
	const runner = runnerOf(sf);
	const counts = countsOf(sf);
	if (!runner && !counts.cases && !counts.asserts) return null;

	return { runner, ...counts };
};

const enrich = (candidates: Candidate[], ctx: FacetContext): Candidate[] => {
	const test = ctx.sf ? testFactsOf(ctx.sf) : null;
	if (!test) return candidates;
	for (const candidate of candidates) {
		// The component readers own `id` where they spoke; the test reader names the
		// file only where nobody else did.
		attach(candidate, { id: candidate.framework?.id ?? id, test });
	}

	return candidates;
};

// Cheap gate: a test runtime imported, or a call spelled like a test API (the
// globals-only flavour — a jest file that imports nothing). A .ts helper pays a
// text scan and, when it calls nothing test-shaped, one import read.
const applies = ({ sf }: FacetContext): boolean =>
	Boolean(sf) && (runnerOf(sf!) !== null || /(^|[^\w$.])(it|test|expect)\s*\(/.test(sf!.getFullText()));

export { id, applies, enrich };
