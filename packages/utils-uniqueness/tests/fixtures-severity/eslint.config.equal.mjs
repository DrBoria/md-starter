// Equal thresholds: every finding that passes the single cut IS an error
// (severity 2), never a warning. Same rules, both cuts at 0.3.
import path from "node:path";
import { fileURLToPath } from "node:url";

import plugin from "../../dist/index.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const options = { indexPath: "off", root: dir, utilsFolder: ["canon/"], exportPath: "reports/utils-catalog-equal.json", cache: true, thresholds: { error: 0.3, warn: 0.3 } };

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
