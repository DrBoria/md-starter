"use strict";

// packages/eslint-plugin/runner/index-runner.ts — the sole owner
// of the ts-morph Project and TypeChecker in the monorepo (§2.3). One parse per
// batch, all taps go through one SourceFile (§2.3, step 2). The quarantine
// of the TypeScript Compiler API in one module shields the products from the
// ecosystem moving to TypeScript 7 (tsgo) or fast parsers.
//
// The `runSinglePassBatch` block — verbatim from §2.3.
// Calls were NOT fitted to real @md-code/utils signatures: encodeBlobZstd(value: unknown)
// and NormalizerTap/EmittedRecord already match the contract.

import { readFileSync } from "node:fs";
import { Project, ts } from "ts-morph";
import type { SourceFile, TypeChecker } from "ts-morph";
import type { Lookup } from "@md-code/utils/collection/lookup";
import { createLookup, setLookup } from "@md-code/utils/collection/lookup";
import { blake2b64 } from "@md-code/utils/hash/layer-hash";
import { encodeBlobZstd } from "@md-code/utils/csr";
import {
	entityToCanonicalShape,
	layer1KindOf,
	namedDeclarationsOf,
	primitiveValueOf,
	tsFunctionToCanonicalIr,
	tsModuleRelations,
} from "@md-code/utils/normalize/ast";
import type { NamedDeclaration } from "@md-code/utils/normalize/ast";
import { styledTemplateToCssDecls, tailwindToCssDecls, tailwindTokensOfTree } from "@md-code/utils/normalize/css";
import { reactHtmlToCanonicalTree } from "@md-code/utils/normalize/markup";
import type { CanonicalValuePiece, Layer1Kind, Relation } from "@md-code/utils/normalize";

import { importBindingsOf, importBindingsOfText, parseSourceText, resolveRelationTarget } from "./relation-targets";
import type { ImportBindings, RelationTargetShape } from "./relation-targets";
import type { ComponentSource, ReactHtmlLimits } from "@md-code/utils/normalize/markup/react-html";
import type { PathCanonicalizer } from "@md-code/eslint-plugin/paths";
import type {
	EmittedRecord,
	NormalizedFile,
	NormalizedPiece,
	NormalizedPieceSourceKind,
	NormalizerTap,
	RelationResolutions,
} from "@md-code/eslint-plugin/rule/types";

/** The result of one batch: file updates and records per namespace. */
export interface BatchResult {
	readonly fileUpdates: Array<{
		readonly fileId: number;
		readonly exportedApiHash: bigint;
		readonly dtsStubBlob: Uint8Array;
	}>;
	readonly byNamespace: Map<
		string,
		Array<{
			readonly fileId: number;
			readonly record: EmittedRecord;
			readonly stream1Blob: Uint8Array;
		}>
	>;
	/**
	 * The relations of the batch's files, as §4.3 wants them in `edges`: ONE set for all four
	 * products, no namespace. The source is named here by its pair `(srcFileId, srcLocalKey)`,
	 * because `record_id` exists only after the session inserts the records.
	 */
	readonly edges: readonly EdgeDraft[];
	/** The finished normal form of each file of the batch — what every tap projected. */
	readonly files: readonly NormalizedFile[];
}

/**
 * One relation of the batch, before it becomes a row of `edges`.
 *
 * `srcFileId` + `srcLocalKey` name the piece that acts: the codec knows no database, so it
 * names the piece the way the file writes it, and the session resolves the pair to a
 * `src_record_id` once the records are inserted (§4.3: the edge belongs to the piece).
 * `dstFileId` is NULL for a target that is not a file of the project — a
 * `node_modules/<package>/<submodule>` or a `global#<name>` (§1.3). The two are written as
 * NUMBERS, not names, so one consumer's `relation-codes.ts` is not another's: the codes come
 * from `rule/relation-codes.ts` in the session, the only place that writes the table.
 */
export interface EdgeDraft {
	readonly srcFileId: number;
	readonly srcLocalKey: string;
	readonly dstFileId: number | null;
	/** `<canonical key>#<symbol>` | `node_modules/<pkg>/<submodule>` | `global#<name>` (§1.3). */
	readonly targetSymbol: string;
	/** The relation's NAME, in the document's vocabulary (§4.3); coded at the write. */
	readonly kind: string;
	/** The refinement of the relation; `null` when §4.3 gives none. */
	readonly subkind: string | null;
}

/**
 * Extract the exported API and the .d.ts stub of one file (§2.3, step 4).
 * Returns the exported-API hash and the compressed .d.ts stub.
 *
 * The stub is built by the native TypeScript declaration emit through ts-morph:
 * `sourceFile.getEmitOutput({ emitOnlyDtsFiles: true })` under `declaration` compilation
 * emits .d.ts text — the declaration of each export with types, WITHOUT the implementation
 * bodies (exactly what makes it 5–10x lighter than full TSX). An export whose
 * declaration cannot be inferred is marked with a diagnostic — such a stub is not
 * created (skipped), see the report.
 */
const buildDtsStub = (sourceFile: SourceFile): string | null => {
	const output = sourceFile.getEmitOutput({ emitOnlyDtsFiles: true });
	if (output.getDiagnostics().length > 0) return null;
	const text = output.getOutputFiles().map((f) => f.getText()).join("\n").trim();
	return text.length > 0 ? text : null;
};

const extractFileApiAndStub = (
	fileId: number,
	sourceFile: SourceFile,
	_checker: TypeChecker | null,
): BatchResult["fileUpdates"][number] => {
	// The canonical API text — the full text of the file squashed to one line
	// (a stable hash, independent of spaces and line breaks).
	const apiText = sourceFile.getFullText().replace(/\s+/g, " ").trim();
	const exportedApiHash = blake2b64(apiText);
	// The .d.ts stub: the native declaration emit. If the declaration is not inferred —
	// skip it (empty stub), see the report.
	const stub = buildDtsStub(sourceFile);
	const dtsStubBlob = encodeBlobZstd({ text: stub ?? "" });

	return { fileId, exportedApiHash, dtsStubBlob };
};
const relationKeyOf = (relation: Relation): string =>
	`${relation.kind}:${relation.subkind ?? ""}:${relation.from}:${relation.target}`;

/**
 * Build the SHARED normal form of one file (§1.2 «the common thing is built once», §2.3 step 2).
 *
 * Pieces come from the single piece rule in `@md-code/utils/normalize/ast/ts-layers` — every
 * named declaration at any nesting level, with the enclosing piece as parent. Each piece gets
 * its layer-1 descriptor, its chain and the layer-2 canonical form plus relations of the codec
 * for its source kind. Markup is read per component piece (its JSX tree belongs to that piece)
 * and Tailwind tokens belong to the piece whose JSX carries the `className`; there are no
 * file-level pseudo pieces.
 */
/** The codec a piece's initializer is read by, decided by the parser's own predicates. */
const declarationSourceKind = (
	declaration: ts.Node,
	initializer: ts.Expression | undefined,
): NormalizedPieceSourceKind => {
	if (ts.isFunctionLike(declaration)) return "function";
	if (
		ts.isClassDeclaration(declaration) ||
		ts.isInterfaceDeclaration(declaration) ||
		ts.isTypeAliasDeclaration(declaration) ||
		ts.isEnumDeclaration(declaration)
	) {
		return "entity";
	}
	if (initializer === undefined) return "value";
	if (ts.isFunctionLike(initializer)) return "function";
	if (ts.isTaggedTemplateExpression(initializer)) return "styled";
	if (ts.isObjectLiteralExpression(initializer)) return "entity";
	return "value";
};

/** Is this node a named declaration piece of its own (the same rule as `namedDeclarationsOf`)? */
const isNamedPieceNode = (node: ts.Node): boolean =>
	(ts.isVariableDeclaration(node) || ts.isDeclarationStatement(node)) && node.name !== undefined;

/** The first JSX node of THIS piece: nested named declarations are other pieces, not this one's markup. */
const ownJsxNodeOf = (root: ts.Node): ts.Node | null => {
	let found: ts.Node | null = null;
	const visit = (node: ts.Node, isRoot: boolean): void => {
		if (found !== null) return;
		if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
			found = node;
			return;
		}
		if (!isRoot && isNamedPieceNode(node)) return;
		node.forEachChild((child) => visit(child, false));
	};
	visit(root, true);
	return found;
};

/**
 * Attach the markup tree and the Tailwind declarations to the piece whose JSX carries
 * them (§2.6: markup is per piece, never a file-level pseudo-piece).
 */
interface MarkupResolution {
        readonly resolveComponent?: (tag: string, fromFileName: string | undefined) => ComponentSource | null;
        readonly limits?: ReactHtmlLimits;
}

const attachMarkupAndTailwind = (
        base: object,
        jsxRoot: ts.Node,
        declaration: NamedDeclaration,
        tagAliases: Lookup<string>,
        fileKey: string,
        resolution: MarkupResolution = {},
): { readonly canonical: unknown; readonly relations: readonly Relation[] } => {
	const jsxNode = ownJsxNodeOf(jsxRoot);
	if (jsxNode === null) return { canonical: base, relations: [] };
	const source = jsxRoot.getSourceFile();
	const lineOfNode = (node: ts.Node): number => source.getLineAndCharacterOfPosition(node.getStart(source)).line;
	// Lines stay relative to the piece declaration's start, as before; the slice only
	// owns the piece's own JSX, so its offset within the piece is added back.
        const lineOffset = lineOfNode(jsxNode);
        // The JSX slice starts at the node's own token: a node on the slice's
        // first line needs the slice's column added to its span.
        const columnOffset = source.getLineAndCharacterOfPosition(jsxNode.getStart(source)).character;
        const markup = reactHtmlToCanonicalTree(jsxNode.getText(source), fileKey, {
                tagAliases,
                from: declaration.localKey,
                lineOffset,
                columnOffset,
                fileSourceText: source.getFullText(),
                ...(resolution.resolveComponent === undefined ? {} : { resolveComponent: resolution.resolveComponent }),
                ...(resolution.limits === undefined ? {} : { limits: resolution.limits }),
        });
	const pieceRelations: Relation[] = [...markup.relations];
	if (markup.canonical === null) return { canonical: base, relations: pieceRelations };
        const tokens = tailwindTokensOfTree(markup.canonical, { authoredOnly: true });
	if (tokens.length === 0) {
		return { canonical: { ...base, markup: markup.canonical }, relations: pieceRelations };
	}
	const tailwind = tailwindToCssDecls(tokens, declaration.localKey, declaration.lineStart);
	pieceRelations.push(...tailwind.relations);
	return {
		canonical: {
			...base,
			markup: markup.canonical,
			tailwindDecls: tailwind.canonical,
			tailwindClasses: tokens.map((raw) => ({
				raw,
				known: tailwind.canonical.some((decl) => decl.sourceToken === raw),
			})),
		},
		relations: pieceRelations,
	};
};

/** The layer-2 form of a `value` piece: what the initializer writes (§2.6). */
const valueCanonicalOf = (
	node: ts.Node,
	initializer: ts.Expression | undefined,
	kind: Layer1Kind,
	compilerSource: ts.SourceFile,
): CanonicalValuePiece => {
	const text = initializer === undefined ? node.getText(compilerSource) : initializer.getText(compilerSource);
	const primitive = initializer === undefined ? undefined : primitiveValueOf(initializer);
	return {
		initializerKind: kind.initializer === null ? kind.own.is : kind.initializer.is,
		text,
		...(primitive === undefined ? {} : { value: primitive }),
	};
};

const normalizeFile = (sourceFile: SourceFile, fileKey: string, markupResolution: MarkupResolution = {}): NormalizedFile => {
	const fullText = sourceFile.getFullText();
	const compilerSource = sourceFile.compilerNode;
	const relations: Relation[] = [...tsModuleRelations(fullText, fileKey)];
	const seenRelations = new Set<string>(relations.map(relationKeyOf));
	const pushRelation = (relation: Relation): void => {
		const id = relationKeyOf(relation);
		if (seenRelations.has(id)) return;
		seenRelations.add(id);
		relations.push(relation);
	};

	const declarations = namedDeclarationsOf(compilerSource);
	const entries = declarations.map((declaration) => {
		const node: ts.Node = declaration.node;
		const initializer = ts.isVariableDeclaration(node) ? node.initializer : undefined;
		return {
			declaration,
			node,
			initializer,
			sourceKind: declarationSourceKind(node, initializer),
			kind: layer1KindOf(declaration.node),
		};
	});

	const tagAliases: Lookup<string> = createLookup<string>();
	for (const entry of entries) {
		if (entry.sourceKind !== "styled") continue;
		if (entry.initializer === undefined || !ts.isTaggedTemplateExpression(entry.initializer)) continue;
		const tag = entry.initializer.tag;
		if (ts.isPropertyAccessExpression(tag)) {
			setLookup(tagAliases, entry.declaration.name, tag.name.getText(compilerSource));
		}
	}

	const pieces: NormalizedPiece[] = [];
	for (const { declaration, node, initializer, sourceKind, kind } of entries) {
		let canonical: unknown = null;
		const pieceRelations: Relation[] = [];

		if (sourceKind === "function") {
			const normalized = tsFunctionToCanonicalIr(fullText, fileKey, declaration.name);
			if (normalized.canonical !== null) {
				pieceRelations.push(...normalized.relations);
                        const attached = attachMarkupAndTailwind(
                                normalized.canonical,
                                initializer ?? node,
                                declaration,
                                tagAliases,
                                fileKey,
                                markupResolution,
                        );
				canonical = attached.canonical;
				pieceRelations.push(...attached.relations);
			}
		} else if (sourceKind === "entity") {
			const shape = entityToCanonicalShape(fullText, declaration.name, fileKey);
			if (shape.canonical !== null) {
				canonical = shape.canonical;
				pieceRelations.push(...shape.relations);
			}
		} else if (sourceKind === "styled") {
			if (initializer !== undefined && ts.isTaggedTemplateExpression(initializer)) {
				const rawTemplate = initializer.template.getText(compilerSource);
				const templateText =
					rawTemplate.startsWith("`") && rawTemplate.endsWith("`") ? rawTemplate.slice(1, -1) : rawTemplate;
				const tag = initializer.tag;
				const elementPath = ts.isPropertyAccessExpression(tag)
					? tag.name.getText(compilerSource)
					: tag.getText(compilerSource);
				// The template content begins right after the opening backtick: its
				// 0-based line and column anchor every declaration's origin span.
				const contentStart = compilerSource.getLineAndCharacterOfPosition(
					initializer.template.getStart(compilerSource) + 1,
				);
				const styled = styledTemplateToCssDecls(templateText, elementPath, declaration.localKey, {
					line: contentStart.line,
					column: contentStart.character,
				});
				canonical = styled.canonical;
				pieceRelations.push(...styled.relations);
			}
		} else {
			const valueCanonical = valueCanonicalOf(node, initializer, kind, compilerSource);
                        const attached = attachMarkupAndTailwind(
                                valueCanonical,
                                initializer ?? node,
                                declaration,
                                tagAliases,
                                fileKey,
                                markupResolution,
                        );
			canonical = attached.canonical;
			pieceRelations.push(...attached.relations);
		}

		for (const relation of pieceRelations) pushRelation({ ...relation, from: declaration.localKey });

		const lineStart = declaration.lineStart;
		const lineEnd = declaration.lineEnd;
		pieces.push({
			localKey: declaration.localKey,
			parentLocalKey: declaration.parentLocalKey,
			kindCode: declaration.kindCode,
			name: declaration.name,
			lineStart,
			lineEnd,
			sizeMetric: lineEnd - lineStart + 1,
			formHash: blake2b64(JSON.stringify(canonical)),
			canonical,
			kind,
			chain: [],
			sourceKind,
		});
	}

	const localKeys = new Set(pieces.map((piece) => piece.localKey));
	const withChains: NormalizedPiece[] = pieces.map((piece) => {
		const targets: string[] = [];
		for (const relation of relations) {
			if (relation.from !== piece.localKey || relation.kind !== "call" || relation.subkind === "styles") continue;
			const target = relation.target;
			if (target.length === 0 || target === piece.localKey || localKeys.has(target)) continue;
			if (!targets.includes(target)) targets.push(target);
		}
		return { ...piece, chain: [piece.localKey, ...targets] };
	});

	const fileLayer = layer1KindOf(sourceFile.compilerNode);
	return {
		fileKey,
		pieces: withChains,
		relations,
		fileKind: { own: fileLayer.own, descendants: fileLayer.descendants },
	};
};
/**
 * The draft of one `edges` row (§4.3). The relation arrives from the codec with its target as the
 * source wrote it; here the target is named WHERE it lives — a project file, a package under
 * `node_modules`, or a global (§1.3) — because only the plugin knows the repository, its aliases
 * and its tsconfig. The relation keeps its NAME and its SUBKIND: the numeric codes are assigned
 * once, where the table is written (`rule/relation-codes.ts`), so the runner never hardcodes a
 * number and one consumer's vocabulary is not another's.
 */
const edgeDraftOf = (
	srcFileId: number,
	relation: Relation,
	fileKey: string,
	canonicalizer: PathCanonicalizer,
	fileIdOf: (canonicalKey: string) => number | null,
	bindings: ImportBindings,
): EdgeDraft => {
	const target = resolveRelationTarget(relation, canonicalizer, fileKey, bindings);

	return {
		srcFileId,
		// The piece that acts, as the codec named it: its `record_id` is resolved by the session
		// once the records are inserted (§4.3 — the edge belongs to the piece, not to a product).
		srcLocalKey: relation.from,
		// NULL for every target that is not a file of the project: a `node_modules/…` or a
		// `global#…`. The row counts either way.
		dstFileId: target.fileKey === null ? null : fileIdOf(target.fileKey),
		targetSymbol: target.targetSymbol,
		kind: relation.kind,
		subkind: relation.subkind,
	};
};

/**
 * Run one batch of files through all active taps: one parse per file, ONE shared normal form,
 * four projections (§2.3 step 3). Returns fileUpdates (exported_api_hash + dts stub per file),
 * byNamespace (records with stream1Blob), the finished normal forms and the relations of the
 * batch as EdgeDrafts — the relations are one set for the whole batch, not one per product (§4.3).
 */
const reexportedNameOf = (sf: ts.SourceFile, name: string): { readonly moduleSpecifier: string; readonly importedName: string } | null => {
	for (const statement of sf.statements) {
		if (!ts.isExportDeclaration(statement) || statement.moduleSpecifier === undefined || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
		const clause = statement.exportClause;
		if (clause === undefined || !ts.isNamedExports(clause)) continue;
		for (const element of clause.elements) {
			if (element.name.text !== name) continue;
			return {
				moduleSpecifier: statement.moduleSpecifier.text,
				importedName: element.propertyName?.text ?? element.name.text,
			};
		}
	}
	return null;
};

const declaresComponentName = (sf: ts.SourceFile, name: string): boolean => {
	let found = false;
	const visit = (node: ts.Node): void => {
		if (found) return;
		if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) {
			found = true;
			return;
		}
		if (ts.isFunctionDeclaration(node) && node.name?.text === name) {
			found = true;
			return;
		}
		if (name === "default") {
			if (ts.isExportAssignment(node)) {
				found = true;
				return;
			}
			if (ts.isFunctionDeclaration(node) && (node.modifiers ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)) {
				found = true;
				return;
			}
		}
		node.forEachChild(visit);
	};
	sf.forEachChild(visit);
	return found;
};

interface ComponentResolverInput {
	readonly canonicalizer: PathCanonicalizer;
	readonly osPathOf: (key: string) => string;
	readonly rootFileKey: string;
	readonly rootSourceText: string;
	readonly rootBindings: ImportBindings;
}

/** Resolve an imported component tag to the text of the file that declares it. */
const createComponentResolver = (input: ComponentResolverInput): ((tag: string, fromFileName: string | undefined) => ComponentSource | null) => {
	const texts = new Map<string, string | null>([[input.rootFileKey, input.rootSourceText]]);
	const bindings = new Map<string, ImportBindings>([[input.rootFileKey, input.rootBindings]]);
	const cache = new Map<string, ComponentSource | null>();
	const textOf = (key: string): string | null => {
		if (texts.has(key)) return texts.get(key) ?? null;
		let text: string | null = null;
		try {
			text = readFileSync(input.osPathOf(key), "utf8");
		} catch {
			text = null;
		}
		texts.set(key, text);
		return text;
	};
	const bindingsOf = (key: string): ImportBindings | null => {
		const cached = bindings.get(key);
		if (cached !== undefined) return cached;
		const text = textOf(key);
		if (text === null) return null;
		const parsed = importBindingsOfText(key, text);
		bindings.set(key, parsed);
		return parsed;
	};
	return (tag, fromFileName) => {
		const fromKey = fromFileName ?? input.rootFileKey;
		const cacheKey = `${fromKey}\u0000${tag}`;
		if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null;
		const dot = tag.indexOf(".");
		if (dot !== -1) {
			cache.set(cacheKey, null);
			return null;
		}
		const binding = bindingsOf(fromKey)?.get(tag);
		if (binding === undefined) {
			cache.set(cacheKey, null);
			return null;
		}
		let moduleSpecifier = binding.moduleSpecifier;
		let importedName = binding.importedName ?? "default";
		let owner = fromKey;
		for (let step = 0; step < 8; step += 1) {
			const resolvedKey = input.canonicalizer.resolveSpecifier(moduleSpecifier, owner);
			if (resolvedKey === null) break;
			const text = textOf(resolvedKey);
			if (text === null) break;
			const parsed = parseSourceText(resolvedKey, text);
			if (declaresComponentName(parsed, importedName)) {
				const result: ComponentSource = { sourceText: text, fileName: resolvedKey, tag: importedName };
				cache.set(cacheKey, result);
				return result;
			}
			const reexport = reexportedNameOf(parsed, importedName);
			if (reexport === null) break;
			moduleSpecifier = reexport.moduleSpecifier;
			importedName = reexport.importedName;
			owner = resolvedKey;
		}
		cache.set(cacheKey, null);
		return null;
	};
};

export const runSinglePassBatch = (
	batchFileIds: readonly number[],
	fileKeyOf: (id: number) => string,
	osPathOf: (key: string) => string,
	dtsStubDeps: ReadonlyMap<string, string>,
	activeTaps: ReadonlyArray<{ readonly tap: NormalizerTap<unknown>; readonly config: unknown }>,
	/** The canonicalizer of the run — the only resolver of a §1.3 specifier, §1.3. */
	canonicalizer: PathCanonicalizer,
	/**
	 * The id of a file of the batch by its canonical key. A target OUTSIDE the batch has no id
	 * here (the runner holds no database); the session resolves it when it writes the row, so
	 * `dstFileId` is null for it and the row still counts (§4.3).
	 */
	fileIdOf: (canonicalKey: string) => number | null,
): BatchResult => {
	const needsChecker = activeTaps.some((t) => t.tap.needsTypeChecker);
	const project = new Project({
		skipAddingFilesFromTsConfig: true,
		compilerOptions: { skipLibCheck: true, declaration: true, jsx: ts.JsxEmit.Preserve },
	});

	// 1. Cross-batch dependencies are substituted with compact .d.ts stubs
	// (5–10x lighter than full TSX).
	for (const [depKey, stubText] of dtsStubDeps) {
		project.createSourceFile(osPathOf(depKey).replace(/\.tsx?$/, ".d.ts"), stubText, { overwrite: true });
	}

	// 2. Each of the 200 target files is parsed EXACTLY once for all
	// active rules.
	const loaded = batchFileIds.map((fileId) => {
		const fileKey = fileKeyOf(fileId);
		return { fileId, fileKey, sourceFile: project.addSourceFileAtPath(osPathOf(fileKey)) };
	});

        const checker = needsChecker ? project.getTypeChecker() : null;
        const markupLimits = activeTaps
                .map(({ tap, config }) => tap.markupLimits?.(config))
                .find((value) => value !== undefined);
        const byNamespace = new Map<string, Array<{ fileId: number; record: EmittedRecord; stream1Blob: Uint8Array }>>();
        for (const { tap } of activeTaps) byNamespace.set(tap.namespace, []);

	const fileUpdates: BatchResult["fileUpdates"] = [];
	const edges: EdgeDraft[] = [];
	const files: NormalizedFile[] = [];

	// Pass 1 — the shared layer ONE per file (§1.2, §2.3 step 2), BEFORE any tap sees the
	// file: the codec writes the normal form of every piece and the relations between them,
	// and the single §1.3 resolver names every target. Sharedness is a batch fact counted
	// here: a target is shared when two or more distinct source pieces of this batch
	// resolved a `call`/`framework` relation to the same target string.
	interface BatchFile {
		readonly fileId: number;
		readonly fileKey: string;
		readonly sourceFile: SourceFile;
		readonly file: NormalizedFile;
		readonly bindings: ImportBindings;
	}
	const batchFiles: BatchFile[] = [];
	const sourcesByTarget = new Map<string, Set<string>>();
	const shapesByTarget = new Map<string, RelationTargetShape>();
	for (const { fileId, fileKey, sourceFile } of loaded) {
		// The entity codec receives the ONE Project's checker and parse — it never creates a
		// program of its own.
		const bindings = importBindingsOf(sourceFile.compilerNode);
		const resolveComponent = createComponentResolver({
			canonicalizer,
			osPathOf,
			rootFileKey: fileKey,
			rootSourceText: sourceFile.getFullText(),
			rootBindings: bindings,
		});
		const file = normalizeFile(sourceFile, fileKey, {
			resolveComponent,
			...(markupLimits === undefined ? {} : { limits: markupLimits }),
		});
		files.push(file);
		batchFiles.push({ fileId, fileKey, sourceFile, file, bindings });
		for (const relation of file.relations) {
			// Only a `call`/`framework` relation is a component usage (§4.3): `import` binds,
			// `read`/`assign` move data — none of them is a use of a target, so none of them
			// makes a target shared.
			if (relation.kind !== "call" || relation.subkind !== "framework") continue;
			const target = resolveRelationTarget(relation, canonicalizer, fileKey, bindings);
			shapesByTarget.set(target.targetSymbol, target.shape);
			let sources = sourcesByTarget.get(target.targetSymbol);
			if (sources === undefined) {
				sources = new Set<string>();
				sourcesByTarget.set(target.targetSymbol, sources);
			}
			sources.add(`${fileId}\u0000${relation.from}`);
		}
	}

	// The facts every tap receives about this batch: the resolved target of one relation and
	// the sharedness of a target — domain-blind, only §1.3 shapes. A target is shared when
	// two or more distinct source pieces of this batch resolved to it AND the plugin named it
	// a project file or a package; a `global#…` target is the markup language, never a shared
	// import (§1.1). NOTE: the runner holds no database, so sharedness is counted over THIS
	// batch's relations only — a target split across two topological batches is not shared at
	// normalize time.
	const resolutionsOf = (fileKey: string, bindings: ImportBindings): RelationResolutions => ({
		targetOf: (relation) => resolveRelationTarget(relation, canonicalizer, fileKey, bindings).targetSymbol,
		isSharedTarget: (target) => {
			const sources = sourcesByTarget.get(target);
			if (sources === undefined || sources.size < 2) return false;
			const shape = shapesByTarget.get(target);
			return shape === "project-file" || shape === "package";
		},
	});

	// Pass 2 — every tap PROJECTS the finished normal form over the batch's resolved facts.
	for (const { fileId, fileKey, sourceFile, file, bindings } of batchFiles) {
		const resolutions = resolutionsOf(fileKey, bindings);
		for (const { tap, config } of activeTaps) {
			const emitted = tap.extract(file, checker, config, resolutions);
			const bucket = byNamespace.get(tap.namespace)!;
			for (const record of emitted) {
				bucket.push({ fileId, record, stream1Blob: encodeBlobZstd(record.stream1Form) });
			}
		}
		// The edges of one file are collected here — the relations belong to the FILE, not to
		// a product, so one file yields ONE set of drafts (§4.3). The source of each edge is
		// the piece the codec named; its `record_id` is resolved by the session, once the
		// records are inserted. A markup tag is resolved through this file's import
		// bindings (`<Edit />` → the module it was imported from).
		for (const relation of file.relations) {
			edges.push(edgeDraftOf(fileId, relation, fileKey, canonicalizer, fileIdOf, bindings));
		}
		fileUpdates.push(extractFileApiAndStub(fileId, sourceFile, checker));
	}

	for (const { sourceFile } of loaded) sourceFile.forget();
	return { fileUpdates, byNamespace, edges, files };
};
