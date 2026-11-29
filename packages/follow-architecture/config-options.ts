"use strict";

// What the rule ACCEPTS — its options, as data. The schema is the contract;
// the typed view is what `create()` reads. Both live here so the option names
// are spelled once.

import type { RawArch } from "./entities/architecture";

// The rule option is either a config path (string or {config}), or the
// architecture object itself. The object form carries the architecture's own
// sections (the raw config) beside the tool's options — the same keys
// `loadArchitecture` reads.
type RuleOptions = Partial<RawArch> & {
	config?: string | RawArch;
	// The TOOL's own inputs — tailwind.config.js, postcss.config.cjs, an SCSS
	// entry. Key → path, read once per run; a key that is declared and unreadable
	// is reported instead of silently empty.
	configs?: Record<string, string>;
	include?: string[];
	exts?: string[];
	similarity?: number;
	// How many barrels a name may pass through before the walk that finds its
	// declaring file stops and leaves the name on the module. Absent = 8.
	barrelDepth?: number;
	ignoreDirs?: string[];
	ignores?: string[];
	exportPath?: string | false;
	// Where the shared repo index lives for this rule, or `false` to run without
	// one. Same values as `--index` on the command line: a path (absolute or
	// repo-relative) or an off switch. Absent = the shared default.
	indexPath?: string | false;
	// Who answers `references`: the type checker (default, exact) or the occurrence
	// index (cheap, approximate). The same choice as `--usage` on the command line.
	usage?: "checker" | "index";
	// Whether a cold index may start the one background warm of this workspace.
	// `false` is the documented way out for a machine that must not spawn anything.
	warmIndex?: boolean;
};

// The schema ESLint validates the options against. `exportPath` is the one
// option for the report file, the same name the sibling rules use for their
// export files; it defaults to `reports/architecture-overview.html` and `false`
// turns it off.
const RULE_SCHEMA = [
	{
		anyOf: [
			{ type: "string" },
			{
				type: "object",
				properties: {
					config: { type: "string" },
					configs: { type: "object" },
					include: { type: "array" },
					exts: { type: "array" },
					similarity: { type: "number" },
					barrelDepth: {
						type: "integer",
						minimum: 1,
						description:
							"How many barrels a name may pass through while the rule looks for the file that declares it. Default 8; a deeper chain stops at the module, as before this walk existed.",
					},
					ignoreDirs: { type: "array" },
					ignores: { type: "array" },
					exportPath: {
						anyOf: [{ type: "string" }, { type: "boolean" }],
						description:
							"Where the HTML overview is written, relative to the repo root. Default `reports/architecture-overview.html`. `false` turns it off.",
					},
					indexPath: {
						anyOf: [{ type: "string" }, { type: "boolean" }],
						description:
							"Where the shared repo index lives, relative to the repo root. Default `.turbo/md-code/file-index.jsonl`. `false` turns the index off.",
					},
					usage: {
						enum: ["checker", "index"],
						description:
							"Who answers `references`: `checker` (default) asks the type checker on a project over the whole repository — exact; `index` counts identifier occurrences in the repo's text — faster and smaller, and wrong where two modules share a name.",
					},
					warmIndex: {
						type: "boolean",
						description:
							"Whether a cold index may start the one background warm of this workspace (`pnpm index:warm`). Default `true`; `false` never spawns a run.",
					},
				},
				additionalProperties: false,
			},
		],
	},
];

// The option as written: a bare string is a config path.
const optionsOf = (raw: string | RuleOptions | undefined): RuleOptions =>
	typeof raw === "string" ? { config: raw } : (raw ?? {});

export { RULE_SCHEMA, optionsOf };
export type { RuleOptions };
