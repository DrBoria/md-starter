import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
import { createTsProject, loadSourceFile, collectCandidates, importNameModules } from "../../entities/ast";
import { walkFile } from "../../code-entities/walk";
import { loadArchitecture } from "../../main";
import * as css from "../../css";
import * as frameworks from "../../frameworks";

// Styles are a READING of the same AST, and they write into the ONE namespace
// every non-TypeScript reader writes into: `framework.css.*` for a template,
// `framework.tailwind.*` for a class list. Nothing is `css.*` any more — a rule
// filters on `framework.css.templates` and on nothing else.

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

const candidatesOf = (code, rel = "a/card.tsx") => {
	const project = createTsProject();
	const sf = loadSourceFile(project, rel, code);
	const candidates = collectCandidates(sf, importNameModules(sf, ".", {}, [rel]), rel, ".");
	frameworks.enrich(candidates, { rel, sf, text: code, repoRoot: "." });

	return css.attachToCandidates(candidates, { sf });
};

// A `const X = …` is two candidates (the declaration and what it holds), and the
// facts land on the tightest span — so a test asks for the piece that is not the
// declaration, falling back to it when the declaration is all there is.
const byName = (candidates, name) => {
	const named = candidates.filter((c) => c.name === name);

	return named.find((c) => c.kind?.own?.is !== "VariableDeclaration") ?? named[0];
};

describe("style reader — the facts live under `framework`", () => {
	it("a template is `framework.css.templates`, and no `css` root is left", () => {
		const card = byName(
			candidatesOf(`import styled from "styled-components";
export const Card = styled.div\`color: red;\`;`),
			"Card",
		);

		expect(card.framework.css.templates).toHaveLength(1);
		expect(card.framework.css.templates[0].tag).toBe("styled.div");
		expect(card.framework.css.templates[0].declarations.map((decl) => decl.prop)).toEqual(["color"]);
		// The old home is GONE: a stale `css:` filter matches nothing, it does not
		// quietly keep working.
		expect(card.css).toBeUndefined();
	});

	it("a class list is `framework.tailwind.classes`", () => {
		const card = byName(candidatesOf(`export const Card = () => <div className="flex p-4" />;`), "Card");

		expect(card.framework.tailwind.classes.map((c) => c.raw)).toEqual(["flex", "p-4"]);
		expect(card.css).toBeUndefined();
	});

	it("a style reading and a component reading share the one namespace", () => {
		const card = byName(
			candidatesOf(`import styled from "styled-components";
export const Card = () => <div className="flex p-4"><Box /></div>;
export const Box = styled.div\`color: red;\`;`),
			"Card",
		);

		expect(card.framework.id).toBe("react");
		expect(card.framework.component).toBe(true);
		expect(card.framework.jsx.map((j) => j.tag)).toEqual(["div", "Box"]);
		// The style facts were attached AFTER the component facts and did not replace
		// them: one namespace, several readers.
		expect(card.framework.tailwind.classes.map((c) => c.raw)).toEqual(["flex", "p-4"]);
	});
});

describe("style reader — a body of nothing but interpolations is still a style block", () => {
	// The template's HOST is whichever piece's span holds its first line — an arrow
	// written on the same line as the tag is the tighter piece, so the file's facts
	// are read as a whole here. What matters is that the template was READ.
	const templatesOf = (candidates) => candidates.flatMap((c) => c.framework?.css?.templates ?? []);

	it("`css` with only an interpolation is a template (the tag is the answer when there is no text)", () => {
		const templates = templatesOf(
			candidatesOf(`import { css } from "styled-components";
export const withFullWidth = css\`
	\${({ $fullWidth }) => ($fullWidth ? "width: 100%" : "")}
\`;`),
		);

		expect(templates).toHaveLength(1);
		expect(templates[0].tag).toBe("css");
		// Nothing is declared OUT here — the declaration sits inside the interpolation,
		// which is read as an expression, not as text.
		expect(templates[0].declarations).toEqual([]);
		expect(templates[0].exprs).toHaveLength(1);
	});

	it("`styled.x` with only an interpolation is a template too", () => {
		const templates = templatesOf(
			candidatesOf(`import styled from "styled-components";
export const Box = styled.div\`\${({ $on }) => ($on ? "color: red" : "")}\`;`),
		);

		expect(templates).toHaveLength(1);
		expect(templates[0].tag).toBe("styled.div");
	});

	it("a non-style tag with no text is still not CSS", () => {
		const piece = byName(candidatesOf(`export const q = sql\`\${table}\`;`), "q");

		expect(piece.framework?.css).toBeUndefined();
	});

	it("a style tag with a body that is NOT a stylesheet stays unread as well", () => {
		// The tag alone never opens the door: a body with text must pass the grammar,
		// and a prose body does not.
		const piece = byName(
			candidatesOf(`import { css } from "styled-components";
export const note = css\`this is just a sentence about styles\`;`),
			"note",
		);

		expect(piece.framework?.css).toBeUndefined();
	});
});

describe("style reader — the real style helpers of this repository", () => {
	// The three files the run used to report as "has no entity": their whole body is
	// an interpolation, so nothing read them as a style block. They are read now.
	const files = [
		["packages/styles/helpers/fullWidth.ts", 1],
		["packages/styles/helpers/offsets.ts", 2],
		["packages/styles/helpers/spaceBetween.ts", 1],
	];

	const arch = loadArchitecture({
		nodes: [{ slug: "root", name: ".", children: ["**"] }],
		entities: [
			{
				slug: "styleBlock",
				name: "style block",
				infer: [{ framework: { css: { templates: { length: { gt: 0 } } } } }],
			},
		],
	});

	for (const [rel, count] of files) {
		it(`${rel} declares ${count} style block(s), classified as one`, () => {
			const project = createTsProject();
			const walked = walkFile({
				rel,
				arch,
				repoRoot,
				repoFiles: [rel],
				project,
				depth: false,
			});
			const templates = walked.candidates.flatMap((c) => c.framework?.css?.templates ?? []);

			expect(templates).toHaveLength(count);
			expect(templates.every((t) => t.tag === "css")).toBe(true);
			expect(walked.classified.candidates.some((c) => String(c.entity ?? "").includes("styleBlock"))).toBe(true);
			// A sanity check that the test reads the file it names, not an empty buffer.
			expect(readFileSync(path.join(repoRoot, rel), "utf8").length).toBeGreaterThan(0);
		});
	}
});
