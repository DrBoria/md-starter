"use strict";

// Normalizes TypeScript source files into a flat list of comparable entities.
//
// An entity is an object literal (top-level, nested inside a function, or
// exported via an export list), a class (declaration or expression), or an
// interface. Each entity carries its properties and methods with canonical
// type strings (see ./types.js) so downstream matchers can compare shapes.
//
// The normalizer is framework-agnostic: frameworks (mobx, zustand, zod, ...)
// run afterwards and re-normalize the entities they recognize.

import { readFileSync } from "node:fs";
import * as path from "node:path";
import { Project, SyntaxKind, ts } from "ts-morph";
import { canonicalType } from "./types.js";
import { extractEnum } from "./enums.js";
import { unionValues } from "./values.js";
import { buildTree } from "./value-tree.js";

// ── The program ─────────────────────────────────────────────────────────────
//
// A type is a question about the WHOLE project. `getType()` on a value imported
// from another file answers `any` when the program cannot resolve that file, and
// an unknown type makes two different shapes look identical — the matcher then
// decides a duplicate on a fact the tool got wrong. So the program is built from
// the repo's own tsconfig (`paths`, `baseUrl` and module resolution live there)
// and reused across files, instead of a fresh single-file project per parse.
// `setTsConfig` is the explicit override for a project that keeps its config
// somewhere else.
let project = null;
let projectConfig;
let explicitConfig = null;
const fileCache = new Map();

// ts-morph renders a type it had to resolve through a module as
// `import("/abs/path").Name`. The path is environment-specific, so the same code
// produced different type strings in different checkouts — and never matched the
// plain `Name` written in an annotation.
const sanitizeTypeText = (text) =>
	String(text || "")
		.replace(/import\("[^"]*"\)\./g, "")
		.replace(/import\("[^"]*"\)/g, "import");

// The canonical spelling of a RESOLVED object/array type: ts-morph prints
// `{ a: string; b: number; }` with spaces and a trailing semicolon, while the
// type-node canonicalizer emits `{a:string;b:number}`. Compact the resolved text
// to the same form so an inferred shape and an annotated shape compare equal.
const compactShape = (text) =>
	String(text || "")
		.replace(/\s+/g, "")
		.replace(/;}/g, "}")
		.replace(/\bArray<([^>]*)>/g, "$1[]")
		.replace(/\bReadonlyArray<([^>]*)>/g, "$1[]");

const setTsConfig = (configPath) => {
	const next = configPath ? path.resolve(configPath) : null;
	if (next === explicitConfig) return;
	explicitConfig = next;
	project = null;
	projectConfig = undefined;
	fileCache.clear();
};

const configFor = (file) => {
	// The file's OWN tree first: a monorepo keeps a tsconfig per package, and the
	// nearest one describes this file. The explicit path is the fallback for a
	// project whose config does not sit above its sources.
	return ts.findConfigFile(path.dirname(file), ts.sys.fileExists) || explicitConfig;
};

// The DECLARATION files a tsconfig pulls in, and nothing else: with
// `skipAddingFilesFromTsConfig` the program has no root files at all, so an ambient
// `.d.ts` the project relies on (a theme augmentation, a global namespace) would not
// be there. Only `include`/`files` entries ending in `.d.ts` are taken, so the glob
// walk of the config never turns into a parse of the tree — 22 ms against 990 ms for
// letting ts-morph add every file, and the program is built lazily from the files the
// rule actually asks about.
const ambientCache = new Map();

const ambientFilesOf = (config) => {
	const known = ambientCache.get(config);
	if (known !== undefined) return known;
	let files = [];
	try {
		const parsed = ts.getParsedCommandLineOfConfigFile(config, {}, {
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: () => {},
		});
		files = (parsed?.fileNames || []).filter((name) => name.endsWith(".d.ts"));
	} catch {
		// A config ts-morph can read but `ts` cannot is not worth a crash: no ambient
		// files is the same answer as a project without any.
		files = [];
	}
	ambientCache.set(config, files);

	return files;
};

const projectFor = (file) => {
	const config = configFor(file);
	if (project && config === projectConfig) return project;
	projectConfig = config;
	// ONE FILE AT A TIME, on purpose: the program this tool needs is the one around
	// the file being read, and adding every file of the tsconfig spent ~1 s in every
	// process before the first question was even asked. Types still resolve exactly
	// as before — module resolution loads the imports on demand from the same config.
	project = config
		? new Project({ tsConfigFilePath: config, skipAddingFilesFromTsConfig: true })
		: new Project({ compilerOptions: { allowJs: true, jsx: 1 /* React */ } });
	if (config) {
		for (const ambient of ambientFilesOf(config)) project.addSourceFileAtPathIfExists(ambient);
	}
	fileCache.clear();

	return project;
};

// Placeholder type strings for values whose concrete type cannot be inferred.
const GENERIC_TYPES = new Set(["object", "array"]);

const call = (node, method, ...args) => {
	const fn = node[method];
	return typeof fn === "function" ? fn.apply(node, args) : undefined;
};

const nodeKind = (node) => {
	const k = call(node, "getKind");
	return typeof k === "number" ? k : undefined;
};

// ts-morph 28 nodes have no getLineNumber(); resolve the line from the
// node's start position against its source file.
const lineOf = (node, sourceFile, atEnd = false) => {
	const pos = call(node, atEnd ? "getEnd" : "getStart");
	if (typeof pos !== "number") return 1;
	const lc = call(sourceFile, "getLineAndColumnAtPos", pos);
	return lc && typeof lc.line === "number" ? lc.line : 1;
};

const isClassLikeNode = (node) => {
	const k = nodeKind(node);
	if (k === undefined) return false;
	return k === SyntaxKind.ClassDeclaration || k === SyntaxKind.ClassExpression;
};

const resolveType = (node) => {
	try {
		return node.getType();
	} catch {
		return null;
	}
};

// ── Declaration identity ─────────────────────────────────────────────────────
//
// Two entities that resolve to the SAME declaration are two references to one
// type — usage, not duplication. Text never sees this: `type A = Shared`,
// `type B = Shared as Renamed`, `type C = import("./shared").Shared` all name the
// same symbol. The symbol walk below follows import aliases and re-exports
// (getSymbol -> getAliasedSymbol) down to the FIRST declaration, and keeps its
// file + start offset — stable under any local name.
const aliasedSymbol = (symbol: any) => {
	if (!symbol) return null;
	try {
		return typeof symbol.isAlias === "function" && symbol.isAlias() ? symbol.getAliasedSymbol() : symbol;
	} catch {
		return null;
	}
};

const declarationIdentity = (symbol: any) => {
	const target = aliasedSymbol(symbol);
	if (!target || typeof target.getDeclarations !== "function") return null;
	const declarations = target.getDeclarations();
	const decl = declarations && declarations[0];
	if (!decl || typeof decl.getStart !== "function" || typeof decl.getSourceFile !== "function") return null;
	try {
		return { file: decl.getSourceFile().getFilePath(), pos: decl.getStart() };
	} catch {
		return null;
	}
};

// The declaration a type node points at (`Shared`, `Shared<T>`, `ns.Shared`).
const identityOfTypeNode = (typeNode: any) => {
	if (!typeNode) return null;
	try {
		const type = typeof typeNode.getType === "function" ? typeNode.getType() : null;
		const fromType = type && typeof type.getSymbol === "function" ? type.getSymbol() : null;
		const direct = fromType || (typeof typeNode.getSymbol === "function" ? typeNode.getSymbol() : null);
		return declarationIdentity(direct);
	} catch {
		return null;
	}
};

// Canonical type string for the value a node expression holds.
const inferType = (node) => {
	try {
		const k = nodeKind(node);

		// `expr as T` — the assertion carries the intended type.
		if (k === SyntaxKind.AsExpression || k === SyntaxKind.TypeAssertionExpression) {
			const typeNode = call(node, "getTypeNode");
			if (typeNode) return canonicalType(typeNode) || "object";
			const resolved = resolveType(node);
			if (resolved) return sanitizeTypeText(resolved.getText()) || "object";
			return "object";
		}

		if (k === SyntaxKind.ArrowFunction || k === SyntaxKind.FunctionExpression) return "function";
		if (k === SyntaxKind.TemplateExpression || k === SyntaxKind.NoSubstitutionTemplateLiteral) return "string";

		const resolved = resolveType(node);
		if (resolved) {
			// Literal-typed initializers (`false`, `3`, `"x"`) resolve to their
			// literal type — map them to the primitive so shapes compare.
			if (typeof resolved.isBooleanLiteral === "function" && resolved.isBooleanLiteral()) return "boolean";
			if (typeof resolved.isNumberLiteral === "function" && resolved.isNumberLiteral()) return "number";
			if (typeof resolved.isStringLiteral === "function" && resolved.isStringLiteral()) return "string";
			if (typeof resolved.isTemplateLiteral === "function" && resolved.isTemplateLiteral()) return "string";
			// An object/array literal resolves to its WIDENED shape
			// (`{a: string}`, `string[]`) — the same form a hand-written type
			// annotation produces. Compact it to the canonical spelling so an
			// unannotated default object compares equal to the interface it mirrors.
			if (k === SyntaxKind.ObjectLiteralExpression || k === SyntaxKind.ArrayLiteralExpression) {
				const shape = compactShape(sanitizeTypeText(resolved.getText()));
				if (shape && shape !== "any" && shape !== "unknown") return shape;
				return k === SyntaxKind.ArrayLiteralExpression ? "array" : "object";
			}
			const text = sanitizeTypeText(resolved.getText());
			if (text && text !== "any" && text !== "unknown") return text;
		}
		return k === SyntaxKind.ArrayLiteralExpression ? "array" : "object";
	} catch {
		return "object";
	}
};

// Properties of an object-literal node: [{ name, type }].
// Factory members (`key: () => ({...})`) contribute the properties of the
// returned object instead of a bare "function" type.
// `x satisfies Foo`, `x as const`, `<Foo>x` — the assertion WRAPS the value, and
// the entity is the value. `isConst` marks `as const`, whose shape is the literal.
const ASSERTION_KINDS = new Map([
	[SyntaxKind.AsExpression, "as"],
	[SyntaxKind.SatisfiesExpression, "satisfies"],
	[SyntaxKind.TypeAssertionExpression, "asserts"],
]);

const assertionOf = (initializer) => {
	let node = initializer;
	while (node && nodeKind(node) === SyntaxKind.ParenthesizedExpression) node = call(node, "getExpression");
	const form = ASSERTION_KINDS.get(nodeKind(node));
	if (!form) return { node: initializer, form: null, type: null, isConst: false };
	const typeNode = call(node, "getTypeNode");
	const type = typeNode ? String(typeNode.getText()) : null;

	return { node: call(node, "getExpression") ?? initializer, form, type, isConst: type === "const" };
};

const objectLiteralMembers = (objectLiteralNode, sourceFile?) => {
	const members = [];
	// The declaration line of a member, when the source file is known. The view
	// anchors a highlight here instead of on an earlier mention of the name.
	const memberLine = (member) => (sourceFile ? { line: lineOf(member, sourceFile) } : {});
	for (const member of call(objectLiteralNode, "getProperties") || []) {
		const name = call(member, "getName");
		if (!name) continue;

		if (call(member, "isMethodDeclaration")) {
			members.push({ name, type: "function", ...memberLine(member) });
			continue;
		}

		if (call(member, "isShorthandPropertyAssignment") || call(member, "isSpreadAssignment")) {
			members.push({ name, type: "object", ...memberLine(member) });
			continue;
		}

		const initializer = call(member, "getInitializer");
		if (!initializer) {
			const typeNode = call(member, "getTypeNode");
			const t = typeNode ? canonicalType(typeNode) || "object" : "object";
			// `Record<number, X>` maps are keyed by numeric id — the keys are
			// data, not shape. Only string-keyed records count as properties.
			if (/^Record<\s*number\b/.test(t)) continue;
			members.push({ name, type: t, ...memberLine(member) });
			continue;
		}

		const k = nodeKind(initializer);
		if (k === SyntaxKind.ArrowFunction || k === SyntaxKind.FunctionExpression) {
			let body = call(initializer, "getBody");
			// `() => ({ ... })` — the object literal is wrapped in parens.
			if (body && nodeKind(body) === SyntaxKind.ParenthesizedExpression) body = call(body, "getExpression");
			const bodyKind = body ? nodeKind(body) : undefined;
			if (body && bodyKind === SyntaxKind.ObjectLiteralExpression) {
				for (const inner of objectLiteralMembers(body, sourceFile)) members.push(inner);
				continue;
			}
			const statements = call(initializer, "getStatements") || [];
			const last = statements[statements.length - 1];
			const ret = last && call(last, "getExpression") ? call(last, "getExpression") : null;
			if (ret && nodeKind(ret) === SyntaxKind.ObjectLiteralExpression) {
				for (const inner of objectLiteralMembers(ret, sourceFile)) members.push(inner);
				continue;
			}
			members.push({ name, type: "function", ...memberLine(member) });
			continue;
		}

		const t = inferType(initializer);
		if (/^Record<\s*number\b/.test(t)) continue;
		members.push({ name, type: t, ...memberLine(member) });
	}
	return members;
};

// Class / interface (declaration or expression) -> entity.
const extractClassLike = (node, { name, exported, sourceFile, isInterface }) => {
	const properties = [];
	const methods = [];

	// `interface Box<T> { value: T }` and `interface Box<U> { value: U }` are the
	// same shape. A declared type parameter is a HOLE, not a name, so every type
	// mentioning one is canonicalized to the same placeholder.
	const holes = (call(node, "getTypeParameters") || []).map((p) => call(p, "getName")).filter(Boolean);
	const canon = (typeNode, fallback) => {
		const text = (typeNode && canonicalType(typeNode)) || fallback;
		if (!holes.length || !text) return text;

		return text.replace(new RegExp(`\\b(?:${holes.join("|")})\\b`, "g"), "§");
	};

	for (const member of call(node, "getMembers") || []) {
		// ts-morph 28 member nodes lack the isPropertyDeclaration()/
		// isMethodDeclaration() predicates — dispatch on the kind instead.
		const mk = nodeKind(member);
		if (mk === SyntaxKind.PropertyDeclaration || mk === SyntaxKind.PropertySignature) {
			const pName = call(member, "getName");
			if (!pName) continue;
			const typeNode = call(member, "getTypeNode");
			const initializer = call(member, "getInitializer");
			let type = typeNode ? canon(typeNode, "object") : initializer ? inferType(initializer) : "object";
			// `receiptUrl?: string` — the question token is an OPTIONAL member,
			// the same shape as `string | undefined` / zod's `.optional()`. Fold
			// it into the canonical type so both spellings compare equal.
			if (call(member, "hasQuestionToken") && !type.endsWith("?")) type = `${type}?`;
			const words = (call(member, "getModifiers") || []).map((x) => x.getText());
			properties.push({
				name: pName,
				type,
				// The declaration line: the view anchors the highlight here, not on
				// an earlier mention of the name in a doc comment above it.
				line: lineOf(member, sourceFile),
				// `#value` is private to the class; `static`/`readonly` say what it is.
				...(String(pName).startsWith("#") ? { private: true } : {}),
				...(words.includes("static") ? { static: true } : {}),
				...(words.includes("readonly") ? { readonly: true } : {}),
			});
			continue;
		}
		if (mk === SyntaxKind.MethodDeclaration || mk === SyntaxKind.MethodSignature) {
			const mName = call(member, "getName");
			if (!mName) continue;
			const paramNodes = call(member, "getParameters") || [];
			const params = paramNodes.map((p) => call(p, "getName") || "");
			// Parameter TYPES are the signature; names are local labels. Capture
			// both so `f(id: string)` ≡ `f(ticketId: string)` compares equal.
			const paramTypes = paramNodes.map((p) => {
				const tn = call(p, "getTypeNode");
				return tn ? canon(tn, "object") : "object";
			});
			const typeNode = call(member, "getReturnType");
			methods.push({
				name: mName,
				params,
				paramTypes,
				returnType: typeNode ? canon(typeNode, "void") : "void",
				line: lineOf(member, sourceFile),
			});
			continue;
		}
		// A getter (`get darkMode(): boolean`) is a READ-ONLY PROPERTY to a reader of
		// the class: it exposes a value under a name, exactly like a readonly field.
		// Extracting it as a property lets a getter-based view be compared with an
		// interface / state object that declares the same fields.
		if (mk === SyntaxKind.GetAccessor) {
			const gName = call(member, "getName");
			if (!gName) continue;
			const typeNode = call(member, "getReturnType");
			properties.push({
				name: gName,
				type: typeNode ? canon(typeNode, "object") : "object",
				line: lineOf(member, sourceFile),
				readonly: true,
			});
			continue;
		}
		// Constructor parameter properties (`constructor(private x: string)`)
		// are Parameters carrying visibility/readonly modifiers — they are
		// properties of the class, not method args.
		if (mk === SyntaxKind.Constructor) {
			for (const prm of call(member, "getParameters") || []) {
				const mods = call(prm, "getModifiers") || [];
				const isParamProperty = mods.some((m) => {
					const t = call(m, "getText");
					return t === "private" || t === "protected" || t === "public" || t === "readonly";
				});
				if (!isParamProperty) continue;
				const pName = call(prm, "getName");
				if (!pName) continue;
				const typeNode = call(prm, "getTypeNode");
				properties.push({ name: pName, type: typeNode ? canonicalType(typeNode) || "object" : "object" });
			}
		}
	}

	const heritage = call(node, "getHeritageClauses") || [];
	const extendsList = [];
	const implementsList = [];
	let heritageIdentity = null;
	for (const clause of heritage) {
		const token = call(clause, "getToken");
		const isExtends = token === SyntaxKind.ExtendsKeyword;
		// ts-morph 28 heritage clauses expose getTypeNodes(), not getExpressions().
		for (const expr of call(clause, "getTypeNodes") || []) {
			const t = canonicalType(expr) || call(expr, "getText") || "";
			if (isExtends) {
				extendsList.push(t);
				if (!heritageIdentity) heritageIdentity = identityOfTypeNode(expr);
			} else implementsList.push(t);
		}
	}

	const line = lineOf(node, sourceFile);
	const endLine = lineOf(node, sourceFile, true);

	// Decorators by NAME: a framework is recognised by what it is told, not
	// by what a file is called.
	const decorators = (call(node, "getDecorators") || []).map((d) => {
		const expr = call(d, "getExpression") ?? d;
		const name = call(expr, "getExpression") ?? expr;

		return String(call(name, "getText") ?? call(expr, "getText") ?? "")
			.split(".")
			.pop();
	});

	return {
		id: `${sourceFile.getFilePath()}#${name}`,
		name,
		kind: isInterface ? "interface" : "class",
		decorators,

		sourceFile: sourceFile.getFilePath(),
		line,
		endLine,
		exported,
		properties,
		methods,
		constructors: [],
		extends: extendsList.length === 1 ? extendsList[0] : extendsList.length > 1 ? extendsList : null,
		implements: implementsList,
		uses: [],
		imports: [],
		framework: null,
		complexity: properties.length + methods.length,
		// A class/interface with NO members of its own is its single base type: it
		// adds nothing, so two such declarations of the same base are two usages of
		// that base. One with own members is a shape of its own and gets no identity.
		resolvedDeclaration:
			properties.length === 0 && methods.length === 0 && extendsList.length === 1 ? heritageIdentity : null,
	};
};

// Type alias -> entity.
//   type X = { ... }         -> kind "type", properties from the literal
//   type X = Y               -> kind "type", aliasOf "Y" (no own shape)
//   type X = SomeType<...>   -> kind "type", typeText = canonical text
// Aliases whose target contains a `typeof` (TypeQuery) are framework
// instance types (e.g. `Instance<typeof Model>`) — the generated type of a
// store, not a hand-written shape — so they are not extracted.
const extractTypeAlias = (node, { name, exported, sourceFile }) => {
	const typeNode = call(node, "getTypeNode");
	if (!typeNode) return null;

	// `typeof` anywhere in the alias target marks a framework instance type
	// (e.g. `Instance<typeof Model>`) — the generated type of a store, not a
	// hand-written shape.
	let hasTypeQuery = false;
	typeNode.forEachDescendant((d) => {
		if (nodeKind(d) === SyntaxKind.TypeQuery) hasTypeQuery = true;
	});
	if (hasTypeQuery) return null;

	const k = nodeKind(typeNode);
	const properties = [];
	const methods = [];
	let aliasOf = null;
	let typeText = null;

	if (k === SyntaxKind.TypeLiteral) {
		for (const member of call(typeNode, "getMembers") || []) {
			const mk = nodeKind(member);
			if (mk === SyntaxKind.PropertySignature) {
				const pName = call(member, "getName");
				if (!pName) continue;
				const tNode = call(member, "getTypeNode");
				let t = tNode ? canonicalType(tNode) || "object" : "object";
				// `x?: T` in a type literal is optional, the same as `T | undefined`.
				if (call(member, "hasQuestionToken") && !t.endsWith("?")) t = `${t}?`;
				// `Record<number, X>` maps are keyed by numeric id — the keys
				// are data, not shape (mirrors objectLiteralMembers).
				if (/^Record<\s*number\b/.test(t)) continue;
				properties.push({ name: pName, type: t, line: lineOf(member, sourceFile) });
			} else if (mk === SyntaxKind.MethodSignature) {
				const mName = call(member, "getName");
				if (!mName) continue;
				const paramNodes = call(member, "getParameters") || [];
				const params = paramNodes.map((p) => call(p, "getName") || "");
				const paramTypes = paramNodes.map((p) => {
					const tn = call(p, "getTypeNode");
					return tn ? canonicalType(tn) || "object" : "object";
				});
				const rtNode = call(member, "getReturnType");
				methods.push({
					name: mName,
					params,
					paramTypes,
					returnType: rtNode ? canonicalType(rtNode) || "void" : "void",
					line: lineOf(member, sourceFile),
				});
			}
		}
	} else if (k === SyntaxKind.TypeReference && (call(typeNode, "getTypeArguments") || []).length === 0) {
		aliasOf = call(typeNode, "getText") || null;
	} else {
		typeText = canonicalType(typeNode) || call(typeNode, "getText") || null;
	}

	const line = lineOf(node, sourceFile);
	const endLine = lineOf(node, sourceFile, true);

	return {
		id: `${sourceFile.getFilePath()}#${name}`,
		name,
		kind: "type",
		sourceFile: sourceFile.getFilePath(),
		line,
		endLine,
		exported,
		properties,
		methods,
		constructors: [],
		extends: null,
		implements: [],
		uses: [],
		imports: [],
		framework: null,
		complexity: properties.length + methods.length,
		aliasOf,
		typeText,
		// `type X = Y` is Y itself under another name. Its IDENTITY is Y's
		// declaration, resolved through aliases and re-exports — text equality on
		// `aliasOf` misses `import { Y as Z }; type X = Z` and
		// `type X = import("./y").Y`. Only a bare reference is a pure alias: a
		// generic instantiation (`Y<T>`) is a shape of its own (typeText).
		resolvedDeclaration: aliasOf ? identityOfTypeNode(typeNode) : null,
		// `type X = "a" | "b"` is a closed set of values — the same set an enum of
		// those values stands for.
		values: unionValues(typeNode),
	};
};

const extractObject = (name, objectNode, { exported, sourceFile, imports }) => {
	const properties = objectLiteralMembers(objectNode, sourceFile);
	const line = lineOf(objectNode, sourceFile);
	const endLine = lineOf(objectNode, sourceFile, true);

	return {
		id: `${sourceFile.getFilePath()}#${name}`,
		name,
		kind: "object",
		sourceFile: sourceFile.getFilePath(),
		line,
		endLine,
		exported,
		properties,
		methods: [],
		constructors: [],
		extends: null,
		implements: [],
		uses: [],
		imports: [...imports],
		framework: null,
		complexity: properties.length,
		// The VALUES the literal stands for: a renamed copy of the same tree is a
		// duplicate even when the names differ (see matcher/values.js).
		valueTree: buildTree(objectNode),
	};
};

// Parses a file (or provided text) and extracts entities.
//
// Returns { entities, sourceFile, text, imports } where sourceFile is the
// ts-morph SourceFile (frameworks inspect it) and imports is the set of named
// import specifiers in the file.
const parseAndExtract = (file, options: any = {}) => {
	const { requireExported = false } = options;
	let text = options.text;
	const program = projectFor(file);
	let sourceFile = fileCache.get(file);
	if (text !== undefined) {
		// The editor's live buffer wins over the disk copy, on the SAME program —
		// so every other file still resolves around it.
		if (!sourceFile || sourceFile.getFullText() !== text)
			sourceFile = program.createSourceFile(file, text, { overwrite: true });
	} else {
		text = readFileSync(file, "utf8");
		if (!sourceFile) sourceFile = program.getSourceFile(file) ?? program.addSourceFileAtPath(file);
		// ts-morph hands back the SourceFile it first read. A long-lived process (the
		// ESLint server) would otherwise keep parsing the file as it was when the rule
		// first saw it, and a saved edit would never reach the registry. The file being
		// linted comes through the `text` branch above, not here.
		else if (sourceFile.getFullText() !== text) sourceFile.refreshFromFileSystemSync();
	}
	fileCache.set(file, sourceFile);

	const imports = new Set();
	for (const decl of call(sourceFile, "getImportDeclarations") || []) {
		for (const spec of call(decl, "getNamedImports") || []) imports.add(call(spec, "getName") || "");
	}

	const entities = [];
	if (/\.e2e\.[cm]?[jt]sx?$/.test(file)) return { entities, sourceFile, text, imports };

	// Names exported via `export { A, B }` lists.
	const exportList = new Set();
	for (const stmt of call(sourceFile, "getStatements") || []) {
		if (call(stmt, "isExportDeclaration")) {
			for (const spec of call(stmt, "getExportedNames") || []) exportList.add(spec);
		}
	}

	const isExported = (node) => {
		const mods = call(node, "getModifiers") || [];
		// The modifier's TEXT is the whole answer: `isKeyword()` is not available on
		// every modifier node in this ts-morph version, and `export default` spells
		// two words.
		return mods.some((m) => String(call(m, "getText")).split(/\s+/).includes("export"));
	};

	const seen = new Set();
	const push = (entity) => {
		if (seen.has(entity.id)) return;
		seen.add(entity.id);
		entities.push(entity);
	};

	sourceFile.forEachDescendant((node) => {
		const k = nodeKind(node);
		if (k === SyntaxKind.VariableStatement) {
			const stmt = node;
			for (const decl of call(stmt, "getDeclarations") || []) {
				const name = call(decl, "getName");
				const declaredInit = call(decl, "getInitializer");
				if (!name || !declaredInit) continue;
				// `x satisfies Foo` / `x as const` — the ASSERTION is not the value: the
				// entity is what stands under it, and the assertion is recorded beside it.
				const assertion = assertionOf(declaredInit);
				const initializer = assertion.node;
				const exported = isExported(stmt) || exportList.has(name);
				if (requireExported && !exported) continue;
				const ik = nodeKind(initializer);
				if (ik === SyntaxKind.ObjectLiteralExpression) {
					// `const x: Foo = { ... }` — a literal annotated with a
					// named type implements that type: the interface/type is
					// the entity, the literal is an instance, not a new one.
					// Only a bare (argument-free) TypeReference counts as a
					// named type — `Record<string, string>` is a generic shape
					// annotation, and the literal is still its own entity.
					const typeNode = call(decl, "getTypeNode");
					const isNamedType =
						typeNode &&
						nodeKind(typeNode) === SyntaxKind.TypeReference &&
						(call(typeNode, "getTypeArguments") || []).length === 0;
					// `const x: Foo = …` and `const x = … satisfies Foo` are one statement:
					// the shape is named, and the literal is an instance of it.
					const namesShape = assertion.form === "satisfies" && assertion.type;
					if (isNamedType || namesShape) continue;
					push({
						...extractObject(name, initializer, { exported, sourceFile, imports }),
						assertion: assertion.form,
						constValue: assertion.isConst,
					});
				} else if (isClassLikeNode(initializer)) {
					const exprName = call(initializer, "getName") || name;
					push(extractClassLike(initializer, { name: exprName, exported, sourceFile, isInterface: false }));
				}
			}
			return;
		}
		if (k === SyntaxKind.ClassDeclaration) {
			push(
				extractClassLike(node, {
					name: call(node, "getName") || "anonymous",
					exported: isExported(node),
					sourceFile,
					isInterface: false,
				}),
			);
			return;
		}
		if (k === SyntaxKind.InterfaceDeclaration) {
			push(
				extractClassLike(node, {
					name: call(node, "getName") || "anonymous",
					exported: isExported(node),
					sourceFile,
					isInterface: true,
				}),
			);
			return;
		}
		if (k === SyntaxKind.TypeAliasDeclaration) {
			const name = call(node, "getName");
			if (!name) return;
			const entity = extractTypeAlias(node, { name, exported: isExported(node), sourceFile });
			if (entity) push(entity);
			return;
		}
		// An enum is a shape like any other: a closed set of names and values.
		if (k === SyntaxKind.EnumDeclaration) {
			const name = call(node, "getName");
			if (!name) return;
			const exported = isExported(node) || exportList.has(name);
			if (requireExported && !exported) return;
			push(extractEnum(node, { name, exported, sourceFile }));
		}
	});

	return { entities, sourceFile, text, imports };
};

// Convenience: entities from a file on disk.
const extractFromFile = (file) => parseAndExtract(file).entities;

export { GENERIC_TYPES, canonicalType, extractFromFile, inferType, objectLiteralMembers, parseAndExtract, setTsConfig };
