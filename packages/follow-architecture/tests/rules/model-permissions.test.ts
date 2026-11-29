import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { main } from "../../main";

// The PERMISSION half of the model: what a kind of code may import, call and
// write. Every case here is a wall the entity's `actions` draws — the answer is
// "may only X, Y do it", never a path in a rule — and the same SAME
// `architecture.yaml` this repository is checked with decides it.
const REPO = "/home/legion/Documents/fun/md-starter";

let root = "";

const write = (rel: string, text: string): void => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, text);
};

// The whole fixture tree is checked at once: a relation is judged against the
// file the import RESOLVES to, and only a scanned target is inside the repo.
// `reportOf` then reads one file's part of the report — the findings it owns.
let cached: string | null = null;
const report = (): string => {
	if (cached !== null) return cached;
	let printed = "";
	const orig = console.log;
	console.log = (s: string) => {
		printed += `${s}\n`;
	};
	const prev = process.cwd();
	process.chdir(root);
	try {
		main(["--config", path.join(root, "architecture.yaml"), "--check"]);
	} finally {
		process.chdir(prev);
		console.log = orig;
	}
	cached = printed;
	
	return cached;
};

const reportOf = (rel: string): string => {
	const printed = report();
	const blocks = printed.split(/\n(?=#### )/).filter((b) => b.includes(`\`${rel}:`));
	const listed = printed.split("\n").filter((line) => line.startsWith(`- \`${rel}\``));

	return [...listed, ...blocks].join("\n");
};

const run = (files: string[]): { code: number; printed: string } => ({
	code: 0,
	printed: files.map(reportOf).join("\n"),
});

// The two vocabulary pieces the UI kinds are judged against: a state container
// and a theme. Both live in their own homes, so the walk judges the IMPORTER.
const STATE_FILE = "packages/components/molecules/Panel/panel-state.ts";
const THEME_FILE = "packages/styles/themes/editor.ts";
const TOKENS_FILE = "packages/styles/themes/tokens/base/colors.ts";

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-model-permissions-"));
	fs.copyFileSync(path.join(REPO, "architecture.yaml"), path.join(root, "architecture.yaml"));

	// a state container, a theme, a tokens table — the targets of the laws
	write(STATE_FILE, `/** The panel's open state. */\nexport const PanelState = createContext(false);\n`);
	write(
		THEME_FILE,
		`import { defineTheme } from "../contract";\n\n/** The editor theme. */\nexport const editor = defineTheme({\n\tcolors: {},\n\tshadows: {},\n\tzIndex: {},\n\tanimation: {},\n\tfont: {},\n\telements: {},\n\toffsets: {},\n\tscreens: {},\n\teffects: {},\n\tgeometry: {},\n});\n`,
	);
	write(TOKENS_FILE, `/** The colour table. */\nexport const colors = { primary: "#000" };\n`);

	// an atom that reads the theme the legal way: the styled callback
	write(
		"packages/components/atoms/Box/styles.ts",
		`import styled from "styled-components";\n\n/** A box. */\nexport const Box = styled.div\`\n\tbackground: \${({ theme }) => theme.colors.primary};\n\`;\n`,
	);
	write(
		"packages/components/atoms/Box/variables.ts",
		`import styled from "styled-components";\n\n/** A box measured by the theme's variables. */\nexport const Measured = styled.div\`\n\tline-height: \${({ theme }) => theme.variables.font.lineHeight};\n\`;\n`,
	);
	// …and the illegal ones: a hook, and an imported theme
	write(
		"packages/components/atoms/Box/hooked.tsx",
		`import styled, { useTheme } from "styled-components";\n\nconst Frame = styled.div\`\n\tdisplay: block;\n\`;\n\n/** A box that asks for the theme. */\nexport const Hooked = () => {\n\tconst theme = useTheme();\n\n\treturn <Frame>{theme.colors.primary}</Frame>;\n};\n`,
	);
	write(
		"packages/components/atoms/Box/imported.ts",
		`import { editor } from "@md/styles/themes/editor";\n\n/** An atom that imports the theme. */\nexport const tint = editor.colors.primary;\n`,
	);

	// a molecule, an atom it renders and a molecule it may not import
	write("packages/components/atoms/Badge/index.tsx", `/** A badge. */\nexport const Badge = () => <span />;\n`);
	write("packages/components/molecules/Button/index.tsx", `/** A button. */\nexport const Button = () => <span />;\n`);
	write(
		"packages/components/molecules/Card/index.tsx",
		`import { Badge } from "../../atoms/Badge";\n\n/** A card. */\nexport const Card = () => <Badge />;\n`,
	);
	write(
		"packages/components/molecules/Card/nested.tsx",
		`import { Button } from "../Button";\nimport { Card } from ".";\n\n/** A card inside a card. */\nexport const Outer = () => (\n\t<Card>\n\t\t<Button />\n\t</Card>\n);\n`,
	);
	write(
		"packages/components/atoms/Badge/uses-card.tsx",
		`import { Card } from "../../molecules/Card";\n\n/** A badge that renders a molecule. */\nexport const Decorated = () => <Card />;\n`,
	);
	write(
		"packages/components/atoms/Badge/uses-state.tsx",
		`import { PanelState } from "../../molecules/Panel/panel-state";\n\n/** A badge that reads a state container. */\nexport const Tinted = () => <span>{String(PanelState)}</span>;\n`,
	);
	write(
		"packages/components/molecules/Card/uses-state.tsx",
		`import { PanelState } from "../Panel/panel-state";\n\n/** A card that reads a state container. */\nexport const Reading = () => <span>{String(PanelState)}</span>;\n`,
	);

	// state writes: the molecule's own `useState`, written directly and through a
	// handler the click passes the setter to
	write(
		"packages/components/molecules/Card/direct.tsx",
		`import { useState } from "react";\n\n/** A card that sets its own state while rendering. */\nexport const Direct = () => {\n\tconst [open, setOpen] = useState(false);\n\tsetOpen(true);\n\n\treturn <span>{String(open)}</span>;\n};\n`,
	);
	write(
		"packages/components/molecules/Card/through.tsx",
		`import { useState } from "react";\n\n/** A card that sets its state from a click. */\nexport const Through = () => {\n\tconst [open, setOpen] = useState(false);\n\n\treturn <button type="button" onClick={() => setOpen(true)}>{String(open)}</button>;\n};\n`,
	);

	// A NAME is followed to its declaration: an atom reached through a barrel,
	// a star, or a default export published under another name is still an atom —
	// allowed to the atom that imports it. A judge that looked the LOCAL name up
	// in the target would find nothing, fall back to the barrel's own folder, and
	// refuse the import as if an atom had imported a molecule.
	write(
		"packages/components/atoms/Leaf/Leaf.tsx",
		`/** A leaf. */\nexport const Leaf = () => <span />;\n\n/** How wide a leaf is. */\nexport const leafSize = (n: number) => n;\n`,
	);
	write("packages/components/atoms/Leaf/Nub.tsx", `/** A nub. */\nconst Nub = () => <span />;\n\nexport default Nub;\n`);
	write("packages/components/molecules/Gate/index.ts", `export { Leaf } from "../../atoms/Leaf/Leaf";\n`);
	write("packages/components/molecules/Shelf/index.ts", `export * from "../../atoms/Leaf/Leaf";\n`);
	write("packages/components/molecules/Tray/index.ts", `export { default as Nub } from "../../atoms/Leaf/Nub";\n`);
	write(
		"packages/components/atoms/Badge/uses-leaf-alias.tsx",
		`import { Leaf as Frond } from "../../molecules/Gate";\n\n/** A badge that renders an atom imported under a local name. */\nexport const Fronded = () => <Frond />;\n`,
	);
	write(
		"packages/components/atoms/Badge/uses-leaf-star.tsx",
		`import { Leaf } from "../../molecules/Shelf";\n\n/** A badge that renders an atom behind a star barrel. */\nexport const Shelved = () => <Leaf />;\n`,
	);
	write(
		"packages/components/atoms/Badge/uses-nub.tsx",
		`import { Nub } from "../../molecules/Tray";\n\n/** A badge that renders a default export published under another name. */\nexport const Trayed = () => <Nub />;\n`,
	);
	// …and a CALL through an alias: `leafSize as size` names an atom function,
	// not the local spelling the module never heard of.
	write(
		"packages/components/atoms/Badge/measures.tsx",
		`import { leafSize as size } from "../Leaf/Leaf";\n\n/** A badge that measures with an alias. */\nexport const Measured = () => <span>{size(2)}</span>;\n`,
	);
	// …and a MOLECULE reached the same way is still a molecule
	write(
		"packages/components/atoms/Badge/uses-card-alias.tsx",
		`import { Card as Decorating } from "../../molecules/Card";\n\n/** A badge that renders a molecule under a local name. */\nexport const Aliased = () => <Decorating />;\n`,
	);
	// …and a name the target does not have: the folder answers, not a random entity
	write(
		"packages/components/atoms/Badge/uses-ghost.tsx",
		`import { nothingHere } from "../../molecules/Card";\n\n/** A badge that imports a name the molecule does not export. */\nexport const Ghosted = () => <span>{String(nothingHere)}</span>;\n`,
	);

	// a section: composing a molecule is its work, mounting a provider is not
	write(
		"packages/sections/Board/index.tsx",
		`import { Card } from "@md-code/components/molecules/Card";\n\n/** The board. */\nexport const Board = () => <Card />;\n`,
	);
	write(
		"packages/sections/Board/mounted.tsx",
		`import { ThemeProvider } from "styled-components";\nimport { Card } from "@md-code/components/molecules/Card";\n\n/** The board, with a theme of its own. */\nexport const ThemedBoard = () => (\n\t<ThemeProvider theme={{}}>\n\t\t<Card />\n\t</ThemeProvider>\n);\n`,
	);

	// …and the places a provider IS the job: a product's report entry
	write(
		"packages/utils-uniqueness/report/main.tsx",
		`import { ThemeProvider } from "styled-components";\nimport { App } from "./app";\n\n/** Mounts the report. */\nexport const mount = () => (\n\t<ThemeProvider theme={{}}>\n\t\t<App />\n\t</ThemeProvider>\n);\n`,
	);
	write("packages/utils-uniqueness/report/app.tsx", `/** The report. */\nexport const App = () => <span />;\n`);

	// a handler holding a tokens table: the tokens are the theme's own
	write(
		"packages/components/molecules/Card/reader.ts",
		`import { colors } from "@md/styles/themes/tokens/base/colors";\n\n/** Reads the colour table. */\nexport const readPrimary = () => colors.primary;\n`,
	);
	// …and the theme package's own global sheet, which may read them
	write(
		"packages/styles/GlobalStyles.ts",
		`import { createGlobalStyle } from "styled-components";\n\n/** The global sheet. */\nexport const GlobalStyles = createGlobalStyle\`\n\tbody {\n\t\tline-height: \${({ theme }) => theme.variables.font.lineHeight};\n\t}\n\`;\n`,
	);
});

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

const REFUSED = "may do it";

describe("what a kind of code may import", () => {
	it("refuses an atom that imports a state container", () => {
		expect(run(["packages/components/atoms/Badge/uses-state.tsx"]).printed).toContain(REFUSED);
		expect(run(["packages/components/atoms/Badge/uses-state.tsx"]).printed).toContain("`state`");
	});

	it("allows a molecule that imports a state container", () => {
		const { printed } = run(["packages/components/molecules/Card/uses-state.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("refuses an atom that imports a molecule", () => {
		const { printed } = run(["packages/components/atoms/Badge/uses-card.tsx"]);
		expect(printed).toContain(REFUSED);
		expect(printed).toContain("`molecule`");
	});

	it("refuses a molecule that imports another molecule", () => {
		const { printed } = run(["packages/components/molecules/Card/nested.tsx"]);
		expect(printed).toContain(REFUSED);
		expect(printed).toContain("`molecule`");
	});

	it("allows a molecule that imports an atom", () => {
		const { printed } = run(["packages/components/molecules/Card/index.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("allows a section that imports a molecule", () => {
		const { printed } = run(["packages/sections/Board/index.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("refuses an atom that imports a theme", () => {
		const { printed } = run(["packages/components/atoms/Box/imported.ts"]);
		expect(printed).toContain(REFUSED);
		expect(printed).toContain("`theme`");
	});

	it("refuses code that imports a tokens table instead of the theme", () => {
		const { printed } = run(["packages/components/molecules/Card/reader.ts"]);
		expect(printed).toContain(REFUSED);
		expect(printed).toContain("`themeTokens`");
	});
});

describe("a state is written by a handler", () => {
	it("refuses a molecule that writes the state it declares", () => {
		const { printed } = run(["packages/components/molecules/Card/direct.tsx"]);
		expect(printed).toContain(REFUSED);
		expect(printed).toContain("changes `setOpen`");
	});

	it("allows the same write through a click's handler", () => {
		const { printed } = run(["packages/components/molecules/Card/through.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});
});

describe("a provider is mounted by the application, not by a section", () => {
	it("refuses a section that mounts a ThemeProvider", () => {
		const { printed } = run(["packages/sections/Board/mounted.tsx"]);
		// The mount is refused by the RULE, not by an import wall: the library is
		// outside the repo, so no relation reaches it — `no-theme-mount-in-a-component`
		// says the sentence.
		expect(printed).toContain("mounts no theme");
	});

	it("allows a product's report to mount one", () => {
		const { printed } = run(["packages/utils-uniqueness/report/main.tsx"]);
		expect(printed).not.toContain("mounts no theme");
	});
});

describe("the theme is read where it is used", () => {
	it("allows the theme in an atom's styled callback", () => {
		const { printed } = run(["packages/components/atoms/Box/styles.ts"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("refuses `useTheme()` in an atom", () => {
		const { printed } = run(["packages/components/atoms/Box/hooked.tsx"]);
		// `useTheme` is the theme read as a HOOK: an atom has one hook (`useRef`), so
		// the refusal is `atom-hooks` — the theme is handed to a leaf by its callback.
		expect(printed).toContain("has one hook");
	});

	it("refuses the theme's `variables` in an atom's styled callback", () => {
		const { printed } = run(["packages/components/atoms/Box/variables.ts"]);
		// A rule speaks, not a wall: the atom reads a table the provider owns, and
		// the sentence is `no-theme-variables`'.
		expect(printed).toContain("reads `theme.variables` in an atom");
	});

	it("allows the theme package's own global sheet to read them", () => {
		const { printed } = run(["packages/styles/GlobalStyles.ts"]);
		expect(printed).not.toContain(REFUSED);
		expect(printed).not.toContain("reads `theme.variables` in an atom");
	});
});

describe("the name is the declaration, not the folder", () => {
	it("follows an import alias to the name the module exports", () => {
		const { printed } = run(["packages/components/atoms/Badge/uses-leaf-alias.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("follows a name through a star barrel", () => {
		const { printed } = run(["packages/components/atoms/Badge/uses-leaf-star.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("follows a default export published under another name", () => {
		const { printed } = run(["packages/components/atoms/Badge/uses-nub.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("follows a call to the declaration its local name was imported from", () => {
		const { printed } = run(["packages/components/atoms/Badge/measures.tsx"]);
		expect(printed).not.toContain(REFUSED);
	});

	it("still refuses a molecule reached under a local name", () => {
		const { printed } = run(["packages/components/atoms/Badge/uses-card-alias.tsx"]);
		expect(printed).toContain(REFUSED);
		expect(printed).toContain("`molecule`");
	});

	it("stays silent when the target has no such name", () => {
		const { printed } = run(["packages/components/atoms/Badge/uses-ghost.tsx"]);
		// No name means no owner: the folder answers, and a folder keeps an open
		// neighbour — so the import is not refused by an entity nobody named.
		expect(printed).not.toContain(REFUSED);
		expect(printed).not.toContain("`themeProvider`");
	});
});
