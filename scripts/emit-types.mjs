#!/usr/bin/env node
/**
 * Emit package type declarations WITHOUT `.js` specifiers in the sources and
 * WITH `.js` specifiers in the published `.d.ts`.
 *
 * The design-system packages (`@md-code/styles`, `@md-code/components`,
 * `@md-code/sections`, `@md-code/utils`) are ESM-only: their declaration files
 * are consumed through `moduleResolution: node16`/`nodenext` by
 * `@arethetypeswrong/cli` (`scripts/check-packages.mjs`, `--profile esm-only`),
 * and in that mode a *relative* ESM specifier must carry an explicit file
 * extension (`TS2835`). Source code, on the other hand, must not carry
 * extensions (they are resolved by the bundler / tsc `bundler` mode).
 *
 * So: compile `tsconfig.build.json` through the TypeScript compiler API
 * (`emitDeclarationOnly`) and run an `afterDeclarations` transformer that
 * appends `.js` to every *relative* specifier that resolves to a `.ts`/`.tsx`
 * file of the same package. Specifiers that already carry an extension are left
 * alone; hand-written `.d.ts` targets are left alone (they are declaration
 * files, not emitted JavaScript).
 *
 * Usage (usually from a package directory via `npm run types`):
 *   node ../../scripts/emit-types.mjs                    # uses ./tsconfig.build.json
 *   node scripts/emit-types.mjs --project packages/styles/tsconfig.build.json
 *   node scripts/emit-types.mjs --outDir /tmp/emit-check # write declarations elsewhere
 *   node scripts/emit-types.mjs --report .artifacts/ts-modules/emit-types.json
 *   node scripts/emit-types.mjs --no-check               # skip pre-emit diagnostics
 *
 * Exit codes: 0 = declarations emitted; 1 = config/emit failure or diagnostics.
 */

import fs from "node:fs";
import path from "node:path";
import { posix } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const argv = process.argv.slice(2);
const argValue = (name, fallback) => {
	const i = argv.indexOf(name);
	return i === -1 ? fallback : argv[i + 1];
};
const hasFlag = (name) => argv.includes(name);

const projectArg = argValue("--project", "tsconfig.build.json");
const outDirArg = argValue("--outDir", null);
const reportArg = argValue("--report", null);
const skipCheck = hasFlag("--no-check");

const host = () => ({
	getCanonicalFileName: (f) => f,
	getCurrentDirectory: () => process.cwd(),
	getNewLine: () => ts.sys.newLine,
});

const configPath = path.resolve(process.cwd(), projectArg);
if (!fs.existsSync(configPath)) {
	console.error(`emit-types: no tsconfig at ${configPath}`);
	process.exit(1);
}

const readResult = ts.readConfigFile(configPath, ts.sys.readFile);
if (readResult.error) {
	console.error(ts.formatDiagnosticsWithColorAndContext([readResult.error], host()));
	process.exit(1);
}

const parsed = ts.parseJsonConfigFileContent(readResult.config, ts.sys, path.dirname(configPath), {}, configPath);

const rootDir = path.resolve(parsed.options.rootDir ?? path.dirname(configPath));
const outDir = path.resolve(outDirArg ?? parsed.options.outDir ?? path.join(path.dirname(configPath), "dist/types"));

const options = {
	...parsed.options,
	noEmit: false,
	emitDeclarationOnly: true,
	declaration: true,
	declarationMap: parsed.options.declarationMap ?? true,
	outDir,
};

// ---------------------------------------------------------------------------
// Index of the package's own sources: "<posix path relative to rootDir>.ts" etc.
// ---------------------------------------------------------------------------
const toPosix = (p) => p.split(path.sep).join("/");
const rootPosix = toPosix(rootDir);

/** @type {Map<string, "ts" | "tsx" | "dts">} */
const sourceIndex = new Map();
for (const sf of parsed.fileNames) {
	const rel = posix.relative(rootPosix, toPosix(path.resolve(sf)));
	if (rel.startsWith("..")) continue;
	const ext = sf.endsWith(".tsx") ? "tsx" : sf.endsWith(".d.ts") ? "dts" : "ts";
	sourceIndex.set(rel, ext);
}

/**
 * Look a relative specifier up against the package sources.
 * Returns the extension of the target or undefined when nothing is found.
 */
function lookup(targetPosixRel) {
	const hit = sourceIndex.get(targetPosixRel);
	if (hit) return hit;
	for (const suffix of [".ts", ".tsx", ".d.ts"]) {
		const found = sourceIndex.get(targetPosixRel + suffix);
		if (found) return found;
	}
	for (const suffix of ["/index.ts", "/index.tsx"]) {
		const found = sourceIndex.get(targetPosixRel + suffix);
		if (found) return found;
	}
	return undefined;
}

const stats = {
	project: toPosix(path.relative(process.cwd(), configPath)),
	outDir: toPosix(path.relative(process.cwd(), outDir)),
	rewritten: [],
	alreadyExtended: [],
	declarationTargets: [],
	unresolved: [],
	emittedFiles: 0,
};

const KNOWN_JS_EXT = /\.(js|jsx|mjs|cjs|json)$/;

/**
 * Compute the extension to append to a module specifier, or null to keep it.
 * `fileDirPosix` is the directory of the *source* file (posix, absolute).
 */
function extensionFor(specifierText, fileDirPosix) {
	if (!specifierText.startsWith("./") && !specifierText.startsWith("../")) return null;
	if (specifierText.endsWith("/")) return null;
	if (/\.d\.ts$/.test(specifierText)) return null;
	const targetAbs = posix.resolve(fileDirPosix, specifierText);
	const rel = posix.relative(rootPosix, targetAbs);
	if (rel.startsWith("..")) {
		stats.unresolved.push({ specifier: specifierText, reason: "outside package rootDir" });
		return null;
	}
	const found = lookup(rel);
	if (found === "dts") {
		stats.declarationTargets.push(specifierText);
		return null;
	}
	if (!found) {
		stats.unresolved.push({ specifier: specifierText, reason: "no matching source" });
		return null;
	}
	return ".js";
}

/** Map the declaration file being printed back to its source directory. */
function sourceDirOf(sourceFile) {
	let fileName = path.resolve(sourceFile.fileName);
	const outRel = posix.relative(toPosix(outDir), toPosix(fileName));
	if (!outRel.startsWith("..")) {
		fileName = path.join(rootDir, path.relative(outDir, fileName));
	}
	return toPosix(path.dirname(fileName));
}

function makeTransformer(context) {
	const { factory } = context;

	const rewrite = (specifier, fileDirPosix) => {
		if (!specifier || !ts.isStringLiteral(specifier)) return specifier;
		const text = specifier.text;
		if (KNOWN_JS_EXT.test(text)) {
			stats.alreadyExtended.push(text);
			return specifier;
		}
		const ext = extensionFor(text, fileDirPosix);
		if (!ext) return specifier;
		stats.rewritten.push(`${text} -> ${text}${ext}`);
		return factory.createStringLiteral(text + ext, specifier.singleQuote);
	};

	const visit = (node, fileDirPosix) => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
			const next = rewrite(node.moduleSpecifier, fileDirPosix);
			if (next !== node.moduleSpecifier) {
				return ts.isImportDeclaration(node)
					? factory.updateImportDeclaration(node, node.modifiers, node.importClause, next, node.attributes)
					: factory.updateExportDeclaration(
							node,
							node.modifiers,
							node.isTypeOnly,
							node.exportClause,
							next,
							node.attributes,
						);
			}
		}
		if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
			const next = rewrite(node.argument.literal, fileDirPosix);
			if (next !== node.argument.literal) {
				return factory.updateImportTypeNode(
					node,
					factory.updateLiteralTypeNode(node.argument, next),
					node.attributes,
					node.typeArguments,
					node.isTypeOf,
				);
			}
		}
		if (ts.isExternalModuleReference(node)) {
			const next = rewrite(node.expression, fileDirPosix);
			if (next !== node.expression) return factory.updateExternalModuleReference(node, next);
		}
		return ts.visitEachChild(node, (child) => visit(child, fileDirPosix), context);
	};

	return (sourceFile) => {
		const dir = sourceDirOf(sourceFile);
		return ts.visitNode(sourceFile, (node) => visit(node, dir));
	};
}

// ---------------------------------------------------------------------------
// Program + emit
// ---------------------------------------------------------------------------
const program = ts.createProgram({
	rootNames: parsed.fileNames,
	options,
	projectReferences: parsed.projectReferences,
});

let failed = false;
if (!skipCheck) {
	const diagnostics = ts.getPreEmitDiagnostics(program);
	if (diagnostics.length > 0) {
		process.stderr.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, host()));
		failed = true;
	}
}

const emitResult = program.emit(undefined, undefined, undefined, true, {
	afterDeclarations: [makeTransformer],
});

const emitDiagnostics = emitResult.diagnostics ?? [];
if (emitDiagnostics.length > 0) {
	process.stderr.write(ts.formatDiagnosticsWithColorAndContext(emitDiagnostics, host()));
	failed = true;
}

for (const sourceFile of program.getSourceFiles()) {
	if (!sourceFile.isDeclarationFile && !emitResult.emitSkipped) stats.emittedFiles += 1;
}

const summary = {
	...stats,
	rewrittenCount: stats.rewritten.length,
	alreadyExtendedCount: stats.alreadyExtended.length,
	declarationTargetCount: stats.declarationTargets.length,
	unresolvedCount: stats.unresolved.length,
	emitSkipped: emitResult.emitSkipped,
};

if (reportArg) {
	const reportPath = path.resolve(process.cwd(), reportArg);
	fs.mkdirSync(path.dirname(reportPath), { recursive: true });
	fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2));
}

console.log(
	`emit-types: ${summary.project} -> ${summary.outDir}: rewritten ${summary.rewrittenCount}, ` +
		`already .js ${summary.alreadyExtendedCount}, .d.ts targets ${summary.declarationTargetCount}, ` +
		`unresolved ${summary.unresolvedCount}${summary.emitSkipped ? ", EMIT SKIPPED" : ""}`,
);
for (const item of summary.unresolved) {
	console.warn(`  unresolved relative specifier ${item.specifier}: ${item.reason}`);
}

process.exit(failed ? 1 : 0);
