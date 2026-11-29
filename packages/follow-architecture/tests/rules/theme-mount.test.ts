import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as yaml from "js-yaml";
import { loadArchitecture } from "../../main";
import { createTsProject } from "../../entities/ast";
import { checkFile } from "../../pipeline";

// THE LAW IS WRITTEN IN `architecture.yaml`: a component mounts no theme. The test
// reads that rule OUT of the real config (so the wording and the filters under test
// are the shipped ones) and asks it of a small tree where the entities are spelled
// by path — atom, section, theme provider, test.
const REAL = path.resolve(import.meta.dirname, "../../../../architecture.yaml");
const RULE_ID = "no-theme-mount-in-a-component";

const shippedRule = (): Record<string, unknown> => {
	const raw = yaml.load(fs.readFileSync(REAL, "utf8")) as { rules: { id: string }[] };
	const rule = raw.rules.find((r) => r.id === RULE_ID);
	if (!rule) throw new Error(`architecture.yaml has no rule ${RULE_ID}`);

	return rule;
};

const root = fs.mkdtempSync(path.join(os.tmpdir(), "fa-theme-mount-"));

const ARCH = `
nodes:
  - slug: root
    name: .
    children: ["**"]

entities:
  - slug: atom
    infer: [{ location: { fileName: { equals: atom } } }]
  - slug: section
    infer: [{ location: { fileName: { equals: pane } } }]
  - slug: themeProvider
    infer: [{ location: { fileName: { equals: mount } } }]
  - slug: testCode
    infer: [{ location: { fileName: { equals: mount-test } } }]
`;

const write = (rel: string, content: string): string => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);

	return abs;
};

write("architecture.yaml", ARCH);
// the shipped rule, beside the entities this tree spells by path
fs.writeFileSync(
	path.join(root, "architecture.yaml"),
	`${ARCH}\nrules:\n${yaml.dump([shippedRule()], { lineWidth: -1 }).split("\n").map((l) => (l ? `  ${l}` : l)).join("\n")}`,
);

const THEME_IMPORT = `import { ThemeProvider } from "styled-components";

export const Panel = ({ children }: { children: React.ReactNode }) => (
  <ThemeProvider theme={{}}>{children}</ThemeProvider>
);
`;

const ALIASED_IMPORT = `import { ThemeProvider as TP } from "styled-components";

export const Pane = ({ children }: { children: React.ReactNode }) => <TP theme={{}}>{children}</TP>;
`;

const abs = {
	atom: write("src/atom.tsx", THEME_IMPORT),
	aliased: write("src/pane.tsx", ALIASED_IMPORT),
	mount: write("src/mount.tsx", THEME_IMPORT),
	test: write("src/mount-test.tsx", THEME_IMPORT),
};
const arch = loadArchitecture(path.join(root, "architecture.yaml"));
arch.repoRoot = root;
const project = createTsProject({ repoRoot: root, aliases: {} });
const repoFiles = Object.values(abs).map((file) => path.relative(root, file));

// The rule a finding belongs to is in its dedupe key: `rule:<id>:…`.
const ruleIds = (file: string): string[] =>
	checkFile(path.join(root, file), arch, project, repoFiles, new Map())
		.map((finding) => String(finding.dedupeKey ?? "").split(":")[1])
		.filter(Boolean);

describe("a component mounts no theme", () => {
	it("an atom importing `ThemeProvider` is reported", () => {
		expect(ruleIds("src/atom.tsx")).toContain(RULE_ID);
	});

	it("the name is judged as written: `ThemeProvider as TP` is the same mount", () => {
		expect(ruleIds("src/pane.tsx")).toContain(RULE_ID);
	});

	it("the mount itself is silent — it is where the theme is installed", () => {
		expect(ruleIds("src/mount.tsx")).not.toContain(RULE_ID);
	});

	it("a test is silent — it mounts whatever it needs", () => {
		expect(ruleIds("src/mount-test.tsx")).not.toContain(RULE_ID);
	});

	it("the rule is in the shipped architecture as a component law over the library import", () => {
		const rule = shippedRule() as { where: unknown[] };
		expect(rule.where).toEqual([
			{ entity: "atom" },
			{ entity: "molecule" },
			{ entity: "section" },
		]);
	});
});
