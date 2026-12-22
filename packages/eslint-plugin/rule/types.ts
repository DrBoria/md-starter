// packages/eslint-plugin/rule/types.ts
import type { Rule } from "eslint";
import type { TypeChecker } from "ts-morph";
import type { DerivedPostingEntry, PostingCsrView, EdgeCsrView } from "@md-code/utils/csr";
import type { Layer1Kind, Relation } from "@md-code/utils/normalize";
import type { ReactHtmlLimits } from "@md-code/utils/normalize/markup/react-html";

/** The product layer hashes of ONE namespace: L2, L3, L4. L1 is shared and has no namespace. */
export interface NamespaceLayerHashes {
  readonly l2Index: bigint;
  readonly l3Match: bigint;
  readonly l4Policy: bigint;
}

/** The shared L1 (normalization) layer: one hash per run, no namespace. */
export interface SharedLayerHash {
  readonly l1Normalize: bigint;
}

/** The payload the shared L1 hash is computed over (§3.1): identical for all four products. */
export interface SharedLayerPayload {
  readonly normalizeVersion: number;
  readonly framework: string;
  readonly capabilities: readonly string[];
}

export interface EmittedRecord {
  readonly localKey: string;
  readonly parentLocalKey: string | null;
  readonly kindCode: number;
  readonly name: string;
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly sizeMetric: number;
  readonly formHash: bigint;
  readonly stream1Form: unknown;
  readonly stream2Postings: ReadonlyArray<{ readonly keyHash: bigint; readonly count: number }>;
  // No edges here: the relations are counted by the level-1 codec once per file and are
  // written to `edges` by the IndexRunner, without a namespace (§2.6 step 2, §4.3 "Who
  // builds": "taps do not see them and do not return them").
}

/** The codec tag of a piece; it names the codec, never a parser SyntaxKind. */
export type NormalizedPieceSourceKind = "function" | "entity" | "styled" | "value";

/**
 * One piece of a file in the finished normal form (§2.3 step 2, layer 2): the form the
 * level-1 codec computed once, before any product sees the file. The tap projects this —
 * it does NOT normalize anything itself (§1.2 "Rule for splitting").
 */
export interface NormalizedPiece {
  /** The piece's local key inside its file. */
  readonly localKey: string;
  /** The parent piece's local key; `null` for a top-level piece. */
  readonly parentLocalKey: string | null;
  /** The layer-1 node-kind code, as the parser's own vocabulary names it. */
  readonly kindCode: number;
  readonly name: string;
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly sizeMetric: number;
  readonly formHash: bigint;
  /** The piece's own canonical form — `CanonicalFunctionIR`, `CanonicalEntityShape`, … */
  readonly canonical: unknown;
  /** Layer 1 as written: the parser's own kind names, ancestors, descendants (§4.0). */
  readonly kind: Layer1Kind;
  /** Call and render names from the piece outwards, starting with the piece's own name. */
  readonly chain: readonly string[];
  /** Which codec produced the piece — `function` | `entity` | `styled` | … */
  readonly sourceKind: NormalizedPieceSourceKind;
}

/**
 * The finished normal form of ONE file (§2.3 step 2): every piece of the file and the
 * relations between pieces, computed by the level-1 codecs ONCE. The relations arrive here
 * already counted by the codec; resolving a target to a file, a package or a global is the
 * plugin's job (§1.3), not the codec's.
 */
export interface NormalizedFile {
  readonly fileKey: string;
  readonly pieces: readonly NormalizedPiece[];
  readonly relations: readonly Relation[];
  /** File-level layer 1: how the barrel is read (§4.0). */
  readonly fileKind: {
    readonly own: Layer1Kind["own"];
    readonly descendants: Layer1Kind["descendants"];
  };
}

/**
 * Batch-scoped facts about the relations the level-1 codec produced for one batch. Relations
 * bypass the taps and are written to `edges` by the IndexRunner (§2.3 step 3), but the runner
 * hands them back to each tap as resolved target strings so a tap can filter its records by
 * relation identity BEFORE its product's L2 keys are written. Domain-blind: it knows nothing
 * of any product's vocabulary, only resolved target strings (§1.3) and the sharedness count.
 */
export interface RelationResolutions {
  /** The resolved target string of one relation (§1.3), or `null` when it stays unresolved. */
  targetOf(relation: Relation): string | null;
  /**
   * True when `target` is an imported-component target (a `node_modules/…#sym` or
   * `<file>#sym` shape, never a `global#…` native-tag shape) held by two or more distinct
   * records of this batch — the target the level-1 codec resolved from two different places.
   */
  isSharedTarget(target: string): boolean;
}

export interface NormalizerTap<TConfig> {
  readonly namespace: string;
  readonly needsTypeChecker: boolean;
  /**
   * The product's budgets for the shared markup resolver (unfold depth, node
   * budget, literal depth/count). The product config owns the numbers; the
   * runner passes them to the level-1 codec, which holds no literal limit.
   */
  readonly markupLimits?: (config: TConfig) => ReactHtmlLimits | undefined;
  /**
   * Project the FINISHED normal form under the product's question (§1.2: the tap is not a
   * normalizer). It receives `NormalizedFile`, not a raw `SourceFile`: the codec already ran
   * once for the whole file. The tap does not count or return relations — those go to `edges`
   * — but it receives `resolutions`, the batch-scoped resolved target strings and sharedness
   * facts, so it can filter records by relation identity before its L2 keys are written.
   */
  readonly extract: (
    file: NormalizedFile,
    checker: TypeChecker | null,
    config: TConfig,
    resolutions: RelationResolutions,
  ) => readonly EmittedRecord[];
}

/**
 * The metadata of ONE record, answered for every record the run's index holds.
 * The product's filters need it about any selected record — not only about the
 * changed ones (§1.4 step 5: a warm pair is one changed record and one that never
 * changed). One entry per record id; `fileKey` is the record's canonical file key,
 * `parentRecordId` the record a piece is nested inside (§ the `records` table's
 * `parent_record_id`), `formHash` the hash of the record's normal form (the
 * `records.form_hash` BLOB, big-endian) — the pair identity the match cache keys on.
 */
export interface RecordMeta {
  readonly fileId: number;
  readonly fileKey: string;
  readonly parentRecordId: number | null;
  readonly formHash: bigint;
  /** The record's own name, as the source declared it (§1.2 the record row). */
  readonly name: string;
  /** The first line of the record's declaration, 0-based. */
  readonly lineStart: number;
  /** The last line of the record's declaration, 0-based. */
  readonly lineEnd: number;
}

/** What the filters read about any record: { fileId, fileKey, parentRecordId, formHash, name, lineStart, lineEnd }. */
export type RecordMetaLookup = (recordId: number) => RecordMeta | null;

export interface SagaStreamContext<TConfig> {
  readonly namespace: string;
  readonly config: TConfig;
  /** The absolute root directory of the run (the ESLint cwd the index is rooted at). */
  readonly rootDir: string;
  /** How many files the shared `files` table holds — the run's scan size. */
  readonly indexedFileCount: number;
  /** How many records of this namespace the run's index holds (`recordMeta` size). */
  readonly recordCount: number;
  /** The shared L1 (normalization) hash of this run — one per run, no namespace. */
  readonly l1Normalize: bigint;
  readonly prevLayers: NamespaceLayerHashes | null;
  readonly nextLayers: NamespaceLayerHashes;
  readonly changedFileIds: ReadonlySet<number>;
  /**
   * The record ids of the changed files, restricted to this namespace (§1.4
   * step 5: the pair selection of the filter stage takes the records of the
   * changed files). EMPTY on a cold run and whenever no file is dirty — the
   * product then selects over every record the index holds.
   */
  readonly changedRecordIds: ReadonlySet<number>;
  /**
   * { fileId, fileKey, parentRecordId } of ANY record of the run's index —
   * the warm pair's unchanged end included (§1.4 step 5). Built from the DB
   * (`records` + `files`), one query.
   */
  readonly recordMeta: RecordMetaLookup;
  /**
   * Direct child records of one record (the pieces nested inside it, by
   * `records.parent_record_id`): each child's id and metadata. Optional so a
   * lightweight stream without the tree still satisfies the contract.
   */
  readonly childRecords?: (recordId: number) => readonly { readonly recordId: number; readonly meta: RecordMeta }[];
  /**
   * The namespace's posting view: the index snapshot plus any derived keys a
   * product's filter stage added through `addDerivedKeys` (the overlay lives
   * for this run only and is never persisted).
   */
  readonly postings: PostingCsrView;
  /**
   * Add derived keys to the in-memory posting overlay after the filter stage
   * and before the matcher stage; the matcher sees them through `postings`.
   */
  readonly addDerivedKeys: (entries: readonly DerivedPostingEntry[]) => void;
  readonly edges: EdgeCsrView;
  readonly readBlob: <T>(recordId: number) => T | null;
  /** A pair's match blob under the CURRENT form hashes of both records (§3.2
   * rule 2): a cached row kept from an older form of either record is not
   * read — `null` means "no usable match", the caller recomputes. */
  readonly readCachedMatches: (
    recordA: number,
    recordB: number,
    formHashA: bigint,
    formHashB: bigint,
  ) => Uint8Array | null;
  /**
   * The verdict this pair already carries under the CURRENT L4 policy (§3.3
   * scenario 4, L4_POLICY_ONLY): `null` when the pair has no cached verdict for
   * the policy hash of this run. The decision-maker reads it to skip a recompute
   * whose match has not changed.
   */
  readonly readCachedVerdicts: (
    recordA: number,
    recordB: number,
  ) => { readonly score: number; readonly tier: number; readonly groupId: number | null; readonly metaBlob: Uint8Array } | null;
  readonly runInMatchWorkers: <TIn, TOut>(workerUrl: string, chunks: readonly TIn[], shared: unknown) => readonly TOut[];
}

export interface DiagnosticReportItem {
  readonly fileKey: string;
  readonly line: number;
  readonly column: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly messageId: string;
  readonly data: Record<string, string | number>;
}

export interface SagaOutput {
  readonly matchesDelta?: ReadonlyArray<{
    readonly recordA: number;
    readonly recordB: number;
    readonly formHashA: bigint;
    readonly formHashB: bigint;
    readonly payload: Uint8Array;
  }>;
  readonly verdictsDelta?: ReadonlyArray<{
    readonly recordA: number;
    readonly recordB: number;
    readonly score: number;
    readonly tier: number;
    readonly groupId: number | null;
    readonly metaBlob: Uint8Array;
  }>;
  readonly diagnostics: readonly DiagnosticReportItem[];
  readonly htmlPayload?: unknown;
}

export interface SagaRulePlugin<TOptions, TConfig> {
  readonly namespace: string;
  readonly meta: Rule.RuleMetaData;
  readonly compileConfig: (
    options: readonly TOptions[],
    settings: Readonly<Record<string, unknown>>,
    rootDir: string,
  ) => {
    readonly config: TConfig;
    readonly layers: NamespaceLayerHashes;
    readonly normalizeLayer: SharedLayerPayload;
    readonly aliasMaps?: readonly Record<string, string | readonly string[]>[];
    readonly normalizerTap: NormalizerTap<TConfig>;
    readonly reindexFromStream1: (recordId: number, form: unknown, config: TConfig) => readonly { keyHash: bigint; count: number }[];
  };
  readonly runSaga: (stream: SagaStreamContext<TConfig>) => SagaOutput;
  readonly htmlViewModule?: string;
}
