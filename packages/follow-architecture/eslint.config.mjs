import path from "node:path";
import { fileURLToPath } from "node:url";
import tseslint from "typescript-eslint";

const here = path.dirname(fileURLToPath(import.meta.url));

// The same rules the other repositories use (code-diff's config is the
// reference): nothing implicit, nothing huge, nothing deep, NO escape hatch —
// `any` and `unknown` are banned outright. What those rules flag is an ORDER:
// extract the shared util/entity, do not argue that the pair "is not really
// alike".
//
// This config is the package's ORDINARY rule set only. The four md-code products
// (follow-architecture, utils/entities/component-uniqueness) are NOT wired here:
// each of them builds a repo-wide state, so running them from every package
// config meant 7 whole-repo FA scans per lint. They now run in ONE process, over
// the whole workspace, from `packages/follow-architecture/eslint.products.config.mjs`
// (root scripts `lint` / `lint:overview`) — this package included.
const SOURCES = [
	"*.ts",
	"bin/**/*.ts",
	"css/**/*.ts",
	"frameworks/**/*.ts",
	"rules/**/*.ts",
	"nodes/**/*.ts",
	"code-entities/**/*.ts",
	"entities/**/*.ts",
	"utils/**/*.ts",
	"report/**/*.ts",
	"report/user-report/src/**/*.{ts,tsx}",
];

export default [
	{ ignores: ["dist/**", "node_modules/**", "reports/**", "tests/**", "*.js", "**/*.js"] },
	...tseslint.configs.recommended.map((config) => ({ ...config, basePath: here, files: SOURCES })),
	{
		basePath: here,
		files: SOURCES,
		languageOptions: {
			parser: tseslint.parser,
			parserOptions: { project: "./tsconfig.eslint.json", tsconfigRootDir: here },
		},
		rules: {
			// ── BASE ────────────────────────────────────────────────────────
			"no-var": "error",
			"prefer-const": "error",
			eqeqeq: ["error", "smart"],
			"no-console": "error",
			"no-debugger": "error",
			"no-duplicate-imports": "error",
			"no-implicit-coercion": "error",
			"no-param-reassign": "error",
			"no-else-return": "error",
			"no-lonely-if": "error",
			"no-nested-ternary": "error",
			"max-depth": ["error", 3],
			"max-params": ["error", 4],
			"max-lines": ["error", { max: 200, skipBlankLines: true, skipComments: true }],
			"max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
			complexity: ["error", 10],
			// ── STRICT TYPES, NO ESCAPE HATCH ───────────────────────────────
			// `any` and `unknown` are banned outright: a payload is either typed
			// or `never`, and an assertion may narrow, never launder.
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/no-unsafe-argument": "error",
			"@typescript-eslint/no-unsafe-call": "error",
			"@typescript-eslint/no-unsafe-member-access": "error",
			"@typescript-eslint/no-unsafe-return": "error",
			"@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
			"@typescript-eslint/no-restricted-types": [
				"error",
				{
					types: {
						unknown: { message: "Unknown is banned: type the payload or use never.", fixWith: "never" },
					},
				},
			],
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports" }],
			"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
			"@typescript-eslint/explicit-module-boundary-types": "error",
		},
	},
	{
		// The CLI and the notices channel are the tool's own voice: printing IS
		// their job. Everywhere else `no-console` stays absolute.
		files: ["bin/**/*.ts", "main.ts", "report/notices.ts", "report/cli-report.ts"],
		rules: { "no-console": "off" },
	},
];
