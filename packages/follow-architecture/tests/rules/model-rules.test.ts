import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { main } from "../../main";

// The MODEL's laws — what a kind of code may not do — are rules, not entity
// walls: a styled block outside an atoms home, a theme handed on as a prop, CSS
// spelled as a string, a `<style>` element, a hook or a declared function in an
// atom, a class. Each one is a finding with its own sentence.
//
// The fixture is a miniature of this repo: the SAME `architecture.yaml` (copied
// into a temporary root), with the files arranged so exactly one law is broken at
// a time. Nothing here asserts the repo's own code — that is what the `*.real`
// tests do.
const REPO = "/home/legion/Documents/fun/md-starter";

let root = "";

const write = (rel: string, text: string): void => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, text);
};

const run = (files: string[]): { code: number; printed: string } => {
	let printed = "";
	const orig = console.log;
	console.log = (s: string) => {
		printed += `${s}\n`;
	};
	const prev = process.cwd();
	process.chdir(root);
	let code = 0;
	try {
		code = main([
			"--config",
			path.join(root, "architecture.yaml"),
			"--check",
			...files.flatMap((f) => ["--files", f]),
		]);
	} finally {
		process.chdir(prev);
		console.log = orig;
	}

	return { code, printed };
};

// A component with nothing to report: the leaf every atom fixture starts from.
const ATOM = `import styled from "styled-components";

/** A box. */
export const Box = styled.div\`
	display: block;
\`;

/** The box. */
export const Surface = () => <Box />;
`;

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-model-rules-"));
	fs.copyFileSync(path.join(REPO, "architecture.yaml"), path.join(root, "architecture.yaml"));

	// an atom, as it should be: one styled block, one useRef, no logic
	write("packages/components/atoms/Box/styles.ts", `import styled from "styled-components";\n\nexport const Box = styled.div\`\n\tdisplay: block;\n\`;\n`);
	write("packages/components/atoms/Box/index.tsx", ATOM);
	// …and the same atom with a `createGlobalStyle`: the theme package's form, and
	// not a styled block a component renders
	write(
		"packages/components/atoms/Box/global.ts",
		`import { createGlobalStyle } from "styled-components";\n\nexport const Global = createGlobalStyle\`\n\tbody { margin: 0; }\n\`;\n`,
	);

	// an atom with a hook and a declared function — two laws broken
	write(
		"packages/components/atoms/Loading/index.tsx",
		`import { useEffect, useState } from "react";\n\n/** A spinner. */\nexport const Loading = () => {\n\tconst [on, setOn] = useState(true);\n\tuseEffect(() => setOn(false), []);\n\n\treturn on ? <span /> : null;\n};\n\nexport function helper(value: number): number {\n\treturn value * 2;\n}\n`,
	);

	// a molecule that builds CSS as a string, hands the theme as a prop and renders
	// a `<style>` element — the CodeView shape
	write(
		"packages/components/molecules/CodeView/index.tsx",
		`import styled, { useTheme } from "styled-components";\n\nconst Frame = styled.div\`\n\tdisplay: block;\n\`;\n\nconst Mark = styled.mark\`\n\tdisplay: inline;\n\`;\n\n/** A code view. */\nexport const CodeView = ({ tint }: { tint: string }) => {\n\tconst theme = useTheme();\n\tconst markColor = theme.colors.mark;\n\tconst matchedCss = \`.matched{background:\${tint};color:\${theme.colors.mark};}\`;\n\n\treturn (\n\t\t<Frame>\n\t\t\t<Mark $color={markColor}>{tint}</Mark>\n\t\t\t<style>{matchedCss}</style>\n\t\t</Frame>\n\t);\n};\n`,
	);

	// a molecule with its own styled block: a leaf's style parked in a molecule
	write(
		"packages/components/molecules/Button/styles.ts",
		`import styled from "styled-components";\n\nexport const Root = styled.button\`\n\tdisplay: block;\n\`;\n`,
	);
	write("packages/components/molecules/Button/index.tsx", `import { Root } from "./styles";\n\n/** A button. */\nexport const Button = () => <Root />;\n`);

	// the theme package's own styles: the contract styles its provider, and a global
	// sheet is legitimate (`createGlobalStyle`)
	write(
		"packages/styles/theme-provider/styles.ts",
		`import styled, { createGlobalStyle } from "styled-components";\n\nexport const MediaProvider = styled.div\`\n\tdisplay: block;\n\`;\n\nexport const ResetStyle = createGlobalStyle\`\n\tbody { margin: 0; }\n\`;\n`,
	);
	write(
		"packages/styles/GlobalStyles.ts",
		`import { createGlobalStyle } from "styled-components";\n\nexport const GlobalStyles = createGlobalStyle\`\n\tbody { margin: 0; }\n\`;\n`,
	);

	// a class, where the utilities live
	write(
		"packages/utils/node/error.ts",
		`/** A failure. */\nexport class ReportedError extends Error {\n\t/** The code. */\n\treadonly code = 1;\n}\n`,
	);
});

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

describe("styled-block-outside-atoms", () => {
	it("reports a styled block declared in a molecule", () => {
		const { printed } = run(["packages/components/molecules/Button/styles.ts"]);
		expect(printed).toContain("is a styled block outside an atoms home");
	});

	it("stays silent for a styled block in an atom", () => {
		const { printed } = run(["packages/components/atoms/Box/styles.ts"]);
		expect(printed).not.toContain("is a styled block outside an atoms home");
	});

	it("stays silent for the theme package's own styles", () => {
		const { printed } = run(["packages/styles/theme-provider/styles.ts"]);
		expect(printed).not.toContain("is a styled block outside an atoms home");
		expect(printed).not.toContain("renders a `<style>` element");
	});
});

describe("createGlobalStyle is not an atom's styled block", () => {
	it("does not call a global sheet a styled block", () => {
		const { printed } = run(["packages/styles/GlobalStyles.ts"]);
		expect(printed).not.toContain("is a styled block outside an atoms home");
	});
});

describe("no-css-strings", () => {
	it("reports CSS assembled as a string", () => {
		const { printed } = run(["packages/components/molecules/CodeView/index.tsx"]);
		expect(printed).toContain("builds CSS as a string");
	});
});

describe("no-style-tag", () => {
	it("reports a rendered `<style>` element", () => {
		const { printed } = run(["packages/components/molecules/CodeView/index.tsx"]);
		expect(printed).toContain("renders a `<style>` element");
	});
});

describe("no-theme-props", () => {
	it("reports the theme handed on as a prop", () => {
		const { printed } = run(["packages/components/molecules/CodeView/index.tsx"]);
		expect(printed).toContain("hands the theme on as");
		expect(printed).toContain("$color");
	});
});

describe("atom-hooks", () => {
	it("reports a hook in an atom", () => {
		const { printed } = run(["packages/components/atoms/Loading/index.tsx"]);
		expect(printed).toContain("calls `useState, useEffect` in an atom");
	});

	it("stays silent for `useRef`", () => {
		write(
			"packages/components/atoms/Input/index.tsx",
			`import { useRef } from "react";\n\nimport styled from "styled-components";\n\nconst Field = styled.input\`\n\tdisplay: block;\n\`;\n\n/** A field. */\nexport const Input = () => {\n\tconst ref = useRef<HTMLInputElement>(null);\n\n\treturn <Field ref={ref} />;\n};\n`,
		);
		const { printed } = run(["packages/components/atoms/Input/index.tsx"]);
		expect(printed).not.toContain("An atom has one hook");
	});
});

describe("pure-function-in-atom", () => {
	it("reports a declared function in an atom", () => {
		const { printed } = run(["packages/components/atoms/Loading/index.tsx"]);
		expect(printed).toContain("is a declared function in an atom");
	});
});

describe("no-classes", () => {
	it("reports a class declaration", () => {
		const { printed } = run(["packages/utils/node/error.ts"]);
		expect(printed).toContain("declares a class");
	});
});
