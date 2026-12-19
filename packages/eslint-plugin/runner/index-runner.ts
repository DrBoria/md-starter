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

import { Project, ts } from "ts-morph";
import type { SourceFile, TypeChecker } from "ts-morph";
import { createLookup, setLookup, type Lookup } from "@md-code/utils/collection/lookup";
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
import type { EntityTypeContext, NamedDeclaration } from "@md-code/utils/normalize/ast";
import { styledTemplateToCssDecls, tailwindToCssDecls, tailwindTokensOfTree } from "@md-code/utils/normalize/css";
import { reactHtmlToCanonicalTree } from "@md-code/utils/normalize/markup";
import type { CanonicalValuePiece, Layer1Kind, Relation } from "@md-code/utils/normalize";

import { resolveRelationTarget } from "./relation-targets";
import type { PathCanonicalizer } from "../paths";
import type {
	EmittedRecord,
	NormalizedFile,
	NormalizedPiece,
	NormalizedPieceSourceKind,
	NormalizerTap,
} from "../rule/types";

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

/** Does the subtree carry a JSX node? The markup codec reads only such text. */
const hasJsxNode = (root: ts.Node): boolean => {
	let found = false;
	const visit = (node: ts.Node): void => {
		if (found) return;
		if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
			found = true;
			return;
		}
		node.forEachChild(visit);
	};
	visit(root);
	return found;
};

/**
 * Attach the markup tree and the Tailwind declarations to the piece whose JSX carries
 * them (§2.6: markup is per piece, never a file-level pseudo-piece).
 */
const attachMarkupAndTailwind = (
	base: object,
	pieceText: string,
	jsxRoot: ts.Node,
	declaration: NamedDeclaration,
	tagAliases: Lookup<string>,
	fileKey: string,
): { readonly canonical: unknown; readonly relations: readonly Relation[] } => {
	if (!hasJsxNode(jsxRoot)) return { canonical: base, relations: [] };
	const markup = reactHtmlToCanonicalTree(pieceText, fileKey, {
		tagAliases,
		from: declaration.localKey,
	});
	const pieceRelations: Relation[] = [...markup.relations];
	if (markup.canonical === null) return { canonical: base, relations: pieceRelations };
	const tokens = tailwindTokensOfTree(markup.canonical);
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

const normalizeFile = (
	sourceFile: SourceFile,
	fileKey: string,
	typeContext: EntityTypeContext | undefined,
): NormalizedFile => {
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
				const pieceText =
					initializer === undefined ? node.getText(compilerSource) : initializer.getText(compilerSource);
				const attached = attachMarkupAndTailwind(
					normalized.canonical,
					pieceText,
					initializer ?? node,
					declaration,
					tagAliases,
					fileKey,
				);
				canonical = attached.canonical;
				pieceRelations.push(...attached.relations);
			}
		} else if (sourceKind === "entity") {
			const shape = entityToCanonicalShape(fullText, declaration.name, fileKey, typeContext);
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
				const styled = styledTemplateToCssDecls(templateText, elementPath, declaration.localKey, declaration.lineStart);
				canonical = styled.canonical;
				pieceRelations.push(...styled.relations);
			}
		} else {
			const valueCanonical = valueCanonicalOf(node, initializer, kind, compilerSource);
			const attached = attachMarkupAndTailwind(
				valueCanonical,
				valueCanonical.text,
				initializer ?? node,
				declaration,
				tagAliases,
				fileKey,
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
): EdgeDraft => {
	const target = resolveRelationTarget(relation, canonicalizer, fileKey);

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
	const byNamespace = new Map<string, Array<{ fileId: number; record: EmittedRecord; stream1Blob: Uint8Array }>>();
	for (const { tap } of activeTaps) byNamespace.set(tap.namespace, []);

	const fileUpdates: BatchResult["fileUpdates"] = [];
	const edges: EdgeDraft[] = [];
	const files: NormalizedFile[] = [];
	for (const { fileId, fileKey, sourceFile } of loaded) {
		// The shared layer is built ONCE per file, before any product sees it (§1.2, §2.3
		// step 2): the codec writes the normal form of every piece and the relations between
		// them, and every tap below only PROJECTS that form. The entity codec receives the
		// ONE Project's checker and parse — it never creates a program of its own.
		const typeContext: EntityTypeContext | undefined =
			checker === null
				? undefined
				: { checker: checker.compilerObject, sourceFile: sourceFile.compilerNode };
		const file = normalizeFile(sourceFile, fileKey, typeContext);
		files.push(file);
		for (const { tap, config } of activeTaps) {
			const emitted = tap.extract(file, checker, config);
			const bucket = byNamespace.get(tap.namespace)!;
			for (const record of emitted) {
				bucket.push({ fileId, record, stream1Blob: encodeBlobZstd(record.stream1Form) });
			}
		}
		// The edges of one file are collected here — the relations belong to the FILE, not to
		// a product, so one file yields ONE set of drafts (§4.3). The source of each edge is
		// the piece the codec named; its `record_id` is resolved by the session, once the
		// records are inserted.
		for (const relation of file.relations) {
			edges.push(edgeDraftOf(fileId, relation, fileKey, canonicalizer, fileIdOf));
		}
		fileUpdates.push(extractFileApiAndStub(fileId, sourceFile, checker));
	}

	for (const { sourceFile } of loaded) sourceFile.forget();
	return { fileUpdates, byNamespace, edges, files };
};
