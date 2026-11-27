import { describe, expect, it } from "vitest";
import { SyntaxKind, type Project, type SourceFile } from "ts-morph";

import { createTsProject, loadSourceFile } from "../../entities/ast";
import { expressionNodesOf } from "../../css/syntax/styled/template";
import { scopeFromProject } from "../../css/value/scope";
import { resolveDeclaration } from "../../css/value/resolve";
import * as css from "../../css";

// ONE KNOWN DIFFERENCE BETWEEN A CLOSURE AND THE REPO'S PROJECT, PINNED.
//
// The value resolver reads `var(--x)` against a scope built from EVERY source
// file of the project (`scopeFromProject`): a component's styles do not declare
// the custom properties they read, a shared global style does, in another file.
// A closure project holds the component and its import closure — so a global
// custom property declared outside that closure is UNDECLARED there, while the
// repo's project resolves it.
//
// The finding count and the declaration are the same either way; only the reason
// inside the message moves: `undeclared-var` in the closure where the whole
// project says `no-object-entity` (an expression that needs an object literal,
// with no object entity named — `objectlessKind`). This test makes that the
// expected state, so a change in either direction is visible.

const PANEL = `
const Panel = styled.div\`
  backdrop-filter: var(--glass-effect);
\`;
`;

// The declaration lives in a file the panel does not import: outside any closure
// built from the panel alone.
const DECLARES = `
const Global = styled.div\`
  --glass-effect: blur(4px);
\`;
`;

type Resolution = ReturnType<typeof resolveDeclaration>;

const projectOf = (files: readonly string[]): { project: Project; file: SourceFile } => {
	const project = createTsProject();
	const file = loadSourceFile(project, "app/panel.tsx", PANEL);
	files.forEach((text, at) => loadSourceFile(project, `app/global${at}.ts`, text));

	return { project, file };
};

const resolveOf = (files: readonly string[]): Resolution => {
	const { file } = projectOf(files);
	const [node] = file.getDescendantsOfKind(SyntaxKind.TaggedTemplateExpression);
	const nodes = expressionNodesOf(node.getTemplate());
	const facts = css.templateFacts(node, { objects: [] });
	const found = facts.declarations.find((decl) => decl.prop === "backdrop-filter");
	if (!found) throw new Error("no backdrop-filter declaration");
	const scope = scopeFromProject(file);

	return resolveDeclaration(found, { scope, expression: (index) => nodes[index] ?? null });
};

const EXPRESSION = `
const Box = styled.div\`
  backdrop-filter: \${(props) => props.theme.effects.texture};
\`;
`;

const resolveExpression = (): Resolution => {
	const project = createTsProject();
	const file = loadSourceFile(project, "app/box.tsx", EXPRESSION);
	const [node] = file.getDescendantsOfKind(SyntaxKind.TaggedTemplateExpression);
	const nodes = expressionNodesOf(node.getTemplate());
	const facts = css.templateFacts(node, { objects: [] });
	const found = facts.declarations.find((decl) => decl.prop === "backdrop-filter");
	if (!found) throw new Error("no backdrop-filter declaration");
	const scope = scopeFromProject(file);

	return resolveDeclaration(found, { scope, expression: (index) => nodes[index] ?? null });
};

describe("a global custom property outside the closure", () => {
	it("is declared when the project holds the file that declares it", () => {
		const resolution = resolveOf([DECLARES]);
		expect(resolution.unresolved.map((item) => item.kind)).toEqual([]);
		expect(resolution.resolvedValues.length).toBeGreaterThan(0);
	});

	it("is undeclared in a project that holds only the panel", () => {
		const resolution = resolveOf([]);
		expect(resolution.resolvedValues).toEqual([]);
		expect(resolution.unresolved.map((item) => item.kind)).toEqual(["undeclared-var"]);
		expect(resolution.unresolved[0].name).toBe("--glass-effect");
	});

	// The reason the two runs' messages differ while their counts do not: an
	// unresolved EXPRESSION with no object entity named reads `no-object-entity`,
	// an undeclared variable keeps its own kind.
	it("keeps the two reasons apart: no-object-entity is not undeclared-var", () => {
		expect(resolveExpression().unresolved.map((item) => item.kind)).toEqual(["no-object-entity"]);
		expect(resolveOf([]).unresolved.map((item) => item.kind)).toEqual(["undeclared-var"]);
	});
});
