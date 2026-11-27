// Flat ESLint config for the severity fixture. Two rules, because ESLint fixes a
// rule's severity in the config: `utils-uniqueness` at "error" (severity 2) and
// `utils-uniqueness-warn` at "warn" (severity 1).
//
// Thresholds: a copy (~1.0) clears the error cut; the loose rewrite sits between.
import path from "node:path";
import { fileURLToPath } from "node:url";

import plugin from "../../dist/index.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const options = { indexPath: "off", root: dir, utilsFolder: ["canon/"], exportPath: "reports/utils-catalog.json", cache: true, thresholds: { error: 0.9, warn: 0.3 } };

export default [
	{
		files: ["app/**/*.ts"],
		plugins: { "md-code": plugin },
		languageOptions: { ecmaVersion: 2022, sourceType: "module" },
		rules: {
			"md-code/utils-uniqueness": ["error", options],
			"md-code/utils-uniqueness-warn": ["warn", options],
		},
	},
];
