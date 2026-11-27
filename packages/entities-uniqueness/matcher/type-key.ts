"use strict";

// The comparison key of a canonical property type.
//
// Optionality is a MODIFIER, not a different type: `string` and `string?`
// (a required field and an optional one, `z.string()` and `z.string().optional()`,
// `x: string` and `x?: string`) describe the same data shape — one merely allows
// absence. Two shapes that differ only in which fields are optional are still
// the same shape, so agreement compares the BASE type, with the trailing `?`
// stripped. The stored type keeps its `?` for display; only the comparison drops it.
//
// SPACING IS NOT PART OF A TYPE. The same canonical type can be spelled with
// different whitespace depending on which normalizer produced it: a synced
// string is `Map<number,Range[]>` while a type read from a `t.frozen<…>()`
// annotation is `Map<number, Range[]>`. Those are the same type. The key
// therefore collapses every whitespace run to one space and drops the spaces
// adjacent to type punctuation (`< > , | & [ ] ( ) { } : ;`), so both spellings
// meet at `Map<number,Range[]>`.
//
// Genuinely different base types (`string` vs `number`, `T[]` vs `Record<K,T>`)
// keep disagreeing — this is not a blanket "types are close enough".

// The normalization is GENERIC (a pure string spelling rule, no entity
// semantics), so it lives in `@md-code/utils/similarity` beside the graduated
// metric that builds on it. Re-exported here so every existing importer and
// test keeps its path.
import { normalizeTypeString } from "@md-code/utils/similarity/type-similarity";

/** The comparison key of a canonical property type (see the notes above). */
const typeKey = (type: unknown): string => normalizeTypeString(type);

/** Do two canonical types agree on their base shape (optionality aside)? */
const typesAgree = (a: unknown, b: unknown): boolean => typeKey(a) === typeKey(b);

export { normalizeTypeString, typeKey, typesAgree };
