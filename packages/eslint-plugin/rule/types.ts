"use strict";
import type { SourceFile, TypeChecker } from "ts-morph";

import type { BaseConfig } from "@md-code/eslint-plugin/config";
/** A rule's options as ESLint validates them. */
export type JsonSchema = Record<string, unknown>;
/** The base options plus the switch the controller itself reads. */
export type BaseRuleConfig = BaseConfig & { readonly progress?: boolean };

// ── §1.2 ROW NORMALIZER, §5.4 ───────────────────────────────────────────────
//
// The normalizers are PURE functions of a batch's `SourceFile` and its
// `TypeChecker`: they depend on nothing but the source code and its imported
// types. The one owner of the ts-morph `Project` is `index/worker.ts`, which
// calls every normalizer of every file once per batch.

/** One entity as §5.3's `entities` table holds it: the columns of that table,
 * with those names. A row the normalizer answers is stored with the form it
 * answered with (`normalized_forms`: `entity_id, normalizer_id,
 * normalizer_version, form_hash, form_blob`). */
export type EntityMeta = {
        readonly entity_id: number;
        readonly file_id: number;
        readonly parent_entity_id: number | null;
        readonly rule_mask: number;
        readonly kind: number;
        readonly name: string;
        readonly line_start: number;
        readonly line_end: number;
        readonly member_count: number;
        readonly symbol_uid: string | null;
};

/** What one normalizer answers for one file: each entity, and the form the
 * entity was normalized into. The form is the product's own shape — to the
 * shared layers it is `unknown`; the workflow of the product that answered it
 * reads it back. */
export type NormalizedEntityOutput = {
        readonly entity: EntityMeta;
        readonly form: unknown;
};

/** One feature a form emits, for the second index of EU/UU/CU. */
export type FeatureEmission = {
        readonly feature: string;
        readonly count: number;
};

/** What a product declares to the shared rule; §1.3 field 2 of the architecture
 * document. The normalizers are the pure per-file passes of §5.4: a small-int
 * id and version — the pair that keys a form in `normalized_forms` — and the
 * pass itself, called as `normalize(sourceFile, checker)` once per file, in
 * the batch `index/worker.ts` owns. `id` / `version` are declared in the
 * product's `constants.ts`, never as literals here. */
export interface ProductRulePlugin<_TConfig extends BaseRuleConfig = BaseRuleConfig> {
        readonly config: { readonly schema: JsonSchema };
        readonly normalizers: ReadonlyArray<{
            readonly id: number;
            readonly version: number;
            readonly normalize: (sourceFile: SourceFile, checker: TypeChecker) => NormalizedEntityOutput[];
            readonly extractFeatures?: (form: unknown) => FeatureEmission[];
        }>;
}
