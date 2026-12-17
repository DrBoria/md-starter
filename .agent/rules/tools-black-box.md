---
trigger: always_on
---

## THE FOUR TOOLS ARE A BLACK BOX (owner's rule, 30.11.2026)

`@md-code/follow-architecture`, `@md-code/entities-uniqueness`, `@md-code/component-uniqueness`
and `@md-code/utils-uniqueness` are ESLint plugins and NOTHING ELSE. Patch them as packages,
then work with them as closed boxes.

The ONLY interface any consumer — and therefore any agent — may know or use:

- `eslint .` from the project root (that is what `pnpm lint` runs). It builds or refreshes the
  index by itself and lints from it. There is nothing to "warm" separately.
- the plugin entry in the project's `eslint.config`, exactly as any ESLint plugin: the package's
  `plugin` object under its namespace in `plugins`, and one rule id under `rules`.
- the rule's options object in that same `rules` entry.

NEVER look for, mention, document, suggest, create or run a custom runner script for the tools
(anything of the shape `node scripts/<something>.mjs`), never spawn index/warm processes from a
rule, never add a CLI entry point that is not `eslint .`. If an agent or a consumer cannot make
the tools work from the README alone, that is a bug in the package or the README — fix THAT.

When delegating work that touches the tools, give the child agent only README-level knowledge of
them (the three bullets above). Where the child cannot proceed, the package or README is wrong:
fix it, do not hand out the internal way.

Acceptance of any change to the tools:
1. every produced page is opened in a browser, clicked through, and screenshotted (the
   `chrome-devtools` MCP server in `.vscode/mcp.json`), and the screenshots are inspected;
2. `eslint .` output is redirected to a file before and after the change and is byte-identical,
   or every difference is listed and approved by the owner.
