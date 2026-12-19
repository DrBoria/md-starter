import { createRequire } from "node:module";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync } from "node:fs";

import {
	runReferenceSheet,
	writeReferenceConfig,
} from "/home/legion/Documents/fun/md-starter/packages/utils/dist/testing/references.js";

const SPECS = {
	cu: {
		pluginModule: "@md-code/component-uniqueness",
		pluginExport: "cuPlugin",
		ruleId: "md/component-uniqueness",
		ruleName: "component-uniqueness",
		files: ["**/*.tsx", "**/*.ts"],
		sheet: "tests/Duplicates/duplicates/styles/promo-styled-vs-tailwind",
		payloadId: "cu-report-data",
	},
	eu: {
		pluginModule: "@md-code/entities-uniqueness",
		pluginExport: "euPlugin",
		ruleId: "md/entities-uniqueness",
		ruleName: "entities-uniqueness",
		files: ["**/*.ts", "**/*.tsx"],
		sheet: "tests/Duplicates/duplicates/methods/file-context",
		payloadId: "eu-report-data",
	},
	uu: {
		pluginModule: "@md-code/utils-uniqueness",
		pluginExport: "uuPlugin",
		ruleId: "md/utils-uniqueness",
		ruleName: "utils-uniqueness",
		files: ["**/*.ts", "**/*.tsx"],
		sheet: "tests/Duplicates/duplicates/structure/calc-score-if-vs-switch",
		payloadId: "uu-report-data",
	},
};

const product = process.argv[2];
const spec = SPECS[product];
if (spec === undefined) throw new Error(`unknown product ${String(product)}`);

const eslintDir = path.dirname(createRequire(import.meta.url).resolve("eslint/package.json"));
const config = writeReferenceConfig({
	fileName: `confidence-probe-${product}.cjs`,
	pluginModule: spec.pluginModule,
	pluginExport: spec.pluginExport,
	ruleId: spec.ruleId,
	ruleName: spec.ruleName,
	ruleOptions: [{ reportHtmlPath: "report.html" }],
	files: spec.files,
	settings: {
		memory: { budgetMb: 1024, batchSize: 200 },
		concurrency: { normalizeWorkers: 1, matchWorkers: 1, rescheduleEvery: 20 },
	},
});

const outDir = path.resolve(process.cwd(), "../../.artifacts/confidence-out");
mkdirSync(outDir, { recursive: true });
const htmlPath = path.join(outDir, `${product}.html`);
try {
	const run = await runReferenceSheet({
		sheetDir: path.resolve(process.cwd(), spec.sheet),
		eslintDir,
		configFile: config,
		patterns: ["."],
		ruleId: spec.ruleId,
		timeoutMs: 120_000,
		copyOut: [{ from: "report.html", to: htmlPath }],
	});
	const html = readFileSync(htmlPath, "utf8");
	const match = new RegExp(
		`<script type="application/json" id="${spec.payloadId}">([\\s\\S]*?)</script>`,
	).exec(html);
	if (match === null) throw new Error("no embedded payload in the report HTML");
	const data = JSON.parse(match[1]);
	console.log(
		`${product} confidences:`,
		data.findings.map((finding) => finding.confidence).join(", "),
		`| timedOut=${String(run.timedOut)} stderr=${JSON.stringify(run.stderr)} messages=${String(run.messages.length)}`,
	);
} finally {
	rmSync(path.dirname(config), { recursive: true, force: true });
	rmSync(htmlPath, { force: true });
}
