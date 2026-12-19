"use strict";

// The repository's ESLint config: plain flat config, the eslint-plugin-prettier way —
// global ignores, the public presets, the four md-code product rules, and the list of
// what this repository does not lint.

const { FlatCompat } = require("@eslint/eslintrc");
const js = require("@eslint/js");
const typescriptEslint = require("@typescript-eslint/eslint-plugin");
const tsParser = require("@typescript-eslint/parser");
const importPlugin = require("eslint-plugin-import");
const security = require("eslint-plugin-security");

const { createSagaRule } = require("@md-code/eslint-plugin/rule/create-saga-rule");
const { euPlugin } = require("@md-code/entities-uniqueness");
const { cuPlugin } = require("@md-code/component-uniqueness");
const { uuPlugin } = require("@md-code/utils-uniqueness");
const { faPlugin } = require("@md-code/follow-architecture");

const entitiesRule = createSagaRule(euPlugin);
const componentsRule = createSagaRule(cuPlugin);
const utilsRule = createSagaRule(uuPlugin);
const architectureRule = createSagaRule(faPlugin);

// These presets still ship legacy string configs only; FlatCompat translates them.
const compat = new FlatCompat({
	baseDirectory: __dirname,
	recommendedConfig: js.configs.recommended,
	allConfig: js.configs.all,
});

// Not linted here: the deployable apps and the platform packages only they consume,
// the tooling scripts, every JS file (the sources are TypeScript — a `.js`, `.cjs`
// or `.mjs` is a config or a build artifact), and the generated output.
const IGNORE = [
	"apps/**",
	"packages/api/**",
	"packages/native/**",
	"packages/vscode-extension-devtool-mcp/**",
	"packages/cli/**",
	"packages/infrastructure/**",
	"packages/stylelint/**",
	"scripts/**",
	"**/*.js",
	"**/*.cjs",
	"**/*.mjs",
	"**/node_modules/**",
	"**/dist/**",
	"**/build/**",
	"**/out/**",
	"**/coverage/**",
	"**/.next/**",
	"**/.keystone/**",
	"**/.vscode-test/**",
	".artifacts/**",
	".turbo/**",
	".changeset/**",
	".agent/**",
	"reports/**",
	"screenshots/**",
];

module.exports = [
	{ ignores: IGNORE },
	...compat
		.extends(
			"eslint:recommended",
			"plugin:@typescript-eslint/recommended",
			"plugin:anti-trojan-source/recommended",
			"plugin:@typescript-eslint/stylistic",
		)
		.map((config) => ({ ...config, files: ["**/*.ts", "**/*.tsx"] })),
	{
		...security.configs.recommended,
		// Every security rule is an `error`: a finding here is a defect, not advice.
		rules: Object.fromEntries(Object.keys(security.rules).map((name) => [`security/${name}`, "error"])),
	},
	{
		files: ["**/*.ts", "**/*.tsx"],
		plugins: { "@typescript-eslint": typescriptEslint, import: importPlugin },
		linterOptions: {
			reportUnusedDisableDirectives: false,
			noInlineConfig: true,
		},
		languageOptions: {
			parser: tsParser,
			ecmaVersion: 2022,
			sourceType: "module",
		},
		rules: {
			"security/detect-object-injection": "off",
			"security/detect-non-literal-fs-filename": "off",
			"no-constant-condition": "off",
			"@typescript-eslint/consistent-type-definitions": "off",
			"@typescript-eslint/dot-notation": "off",
			"@typescript-eslint/prefer-nullish-coalescing": "off",
			"@typescript-eslint/no-base-to-string": "off",
			"@typescript-eslint/no-empty-function": "off",
			"@typescript-eslint/array-type": "off",
			"@typescript-eslint/no-unsafe-argument": "off",
			"@typescript-eslint/no-unsafe-member-access": "off",
			"@typescript-eslint/no-unnecessary-type-assertion": "off",
			"@typescript-eslint/no-unsafe-call": "off",
			"@typescript-eslint/unbound-method": "off",
			"@typescript-eslint/non-nullable-type-assertion-style": "off",
			"@typescript-eslint/restrict-template-expressions": "off",
			"@typescript-eslint/no-unused-vars": [
				"error",
				{
					argsIgnorePattern: "^_",
					varsIgnorePattern: "^_",
				},
			],
			// Type-aware: needs `parserOptions.project`, which a plain config has not.
			"@typescript-eslint/no-misused-promises": "off",
			"@typescript-eslint/consistent-type-imports": [
				"warn",
				{
					prefer: "type-imports",
					fixStyle: "separate-type-imports",
				},
			],
			"import/consistent-type-specifier-style": ["error", "prefer-top-level"],
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/no-unsafe-return": "off",
			"@typescript-eslint/no-redundant-type-constituents": "off",
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/ban-ts-comment": [
				"error",
				{
					"ts-expect-error": true,
					"ts-ignore": true,
					"ts-nocheck": true,
					"ts-check": true,
					minimumDescriptionLength: 3,
				},
			],
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["../*"],
							message:
								"Relative imports from parent directories are forbidden. Please use absolute imports (e.g. @md/...) or sibling imports (./).",
						},
					],
				},
			],
			"no-restricted-syntax": [
				"error",
				{
					selector:
						"TSAsExpression[typeAnnotation.type='TSTypeReference'][typeAnnotation.typeName.name='unknown'], TSAsExpression[typeAnnotation.type='TSUnknownKeyword']",
					message: "Do not use `as unknown`. It is strictly forbidden.",
				},
				{
					selector:
						"VariableDeclarator[id.name=/^[A-Z][A-Z0-9_]*$/][init.type='Literal'][init.value=/^#([0-9a-fA-F]{3}){1,2}$/]",
					message: "Do not define hex color constants. Use theme variables instead.",
				},
				{
					selector:
						"VariableDeclarator[id.name=/^[A-Z][A-Z0-9_]*$/][init.type='Literal'][init.value=/^-?\\d+(\\.\\d+)?(px|rem|em|vh|vw|%)$/]",
					message: "Do not define CSS unit constants. Use theme variables instead.",
				},
			],
			"no-warning-comments": [
				"error",
				{
					terms: [
						"eslint-disable",
						"eslint-disable-next-line",
						"eslint-disable-line",
						"eslint-enable",
						"stylelint-disable",
						"stylelint-disable-next-line",
						"stylelint-disable-line",
						"prettier-ignore",
						"ts-ignore",
						"ts-nocheck",
						"ts-check",
						"ts-expect-error",
					],
					location: "anywhere",
				},
			],
		},
	},
	{
		files: ["packages/**/*.ts", "packages/**/*.tsx"],
		plugins: {
			"md-code-entities": { rules: { "entities-uniqueness": entitiesRule } },
			"md-code-components": { rules: { "component-uniqueness": componentsRule } },
			"md-code-utils": { rules: { "utils-uniqueness": utilsRule } },
			"md-code-arch": { rules: { "follow-architecture": architectureRule } },
		},
		settings: {
			memory: { budgetMb: 1024, batchSize: 200 },
			concurrency: { normalizeWorkers: 1, matchWorkers: 1, rescheduleEvery: 20 },
		},
		rules: {
			"md-code-entities/entities-uniqueness": "error",
			"md-code-components/component-uniqueness": "error",
			"md-code-utils/utils-uniqueness": "error",
			"md-code-arch/follow-architecture": ["error", { architecturePath: "architecture.yaml" }],
		},
	},
];
