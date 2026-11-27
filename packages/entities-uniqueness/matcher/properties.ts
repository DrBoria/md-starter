"use strict";

// Jaccard + overlap coefficient over property names.
//
// `ignoredMembers` is a *config-supplied* list (default: id/createdAt/updatedAt
// and friends) — it is never hardcoded here. Property *types* are compared via
// the canonical type string, so `string | null` ≡ `string?`.

import { GENERIC_TYPES } from "@md-code/entities-uniqueness/normalizer/index.js";
import { DEFAULT_TUNING } from "@md-code/entities-uniqueness/tuning.js";
import { typesAgree } from "./type-key";

// ── Per-entity views: built ONCE per (entity, ignored-set) ──────────────────
//
// The name set, the name→type map and the brand set depend only on the entity
// and the ignored-member list, never on the pair. A full scan compared every
// pair, so these were rebuilt O(n²) times; a WeakMap keyed by the entity (with
// the ignored set stored beside the view so a different ignore list invalidates
// it) makes them O(n).
type EntityView = {
	ignored: Set<string>;
	names: Set<string>;
	typeMap: Map<string, string>;
	brands: Set<string>;
	/** Count of named properties BEFORE ignores — the tiny-shape discount uses it. */
	total: number;
};

const ignoredSets = new WeakMap<readonly string[], Set<string>>();
const ignoredOf = (list): Set<string> => {
	if (!Array.isArray(list)) return new Set<string>();
	let set = ignoredSets.get(list);
	if (!set) {
		set = new Set<string>(list);
		ignoredSets.set(list, set);
	}

	return set;
};

const views = new WeakMap<object, EntityView>();
const viewOf = (entity, ignored: Set<string>): EntityView => {
	const prev = views.get(entity);
	if (prev && prev.ignored === ignored) return prev;
	const props: any[] = entity.properties || [];
	const names = new Set<string>(props.map((p) => p.name).filter((n): n is string => Boolean(n) && !ignored.has(n)));
	const typeMap = new Map<string, string>(props.map((p) => [p.name, p.type]));
	const brands = new Set<string>(
		props.filter((p) => p && (p.type === "true" || p.type === "false")).map((p) => p.name),
	);
	const view: EntityView = { ignored, names, typeMap, brands, total: props.filter((p) => p && p.name).length };
	views.set(entity, view);

	return view;
};

/** A memoised, ignored-filtered name set for one entity — shared with the
 *  candidates pass so both compute the same set once. */
const entityNameSet = (entity, ignored) => viewOf(entity, ignored).names;

/** Shared property names split by canonical-type agreement (ignored members are
 *  already stripped from `names`). A name that is present on both sides with a
 *  DIFFERENT type is not a shared property: one extracted field cannot carry two
 *  types, so only `same` may form an extraction core; `differ` is evidence
 *  ("same name, different type") and never support. */
const sharedTypeNames = (a, b, ignored: Set<string>) => {
	const va = viewOf(a, ignored);
	const vb = viewOf(b, ignored);
	const same: string[] = [];
	const differ: string[] = [];
	for (const name of va.names) {
		if (!vb.names.has(name)) continue;
		if (typesAgree(va.typeMap.get(name), vb.typeMap.get(name))) same.push(name);
		else differ.push(name);
	}

	return { same, differ };
};

const jaccard = (a, b) => {
	if (a.size === 0 && b.size === 0) return 1;
	if (a.size === 0 || b.size === 0) return 0;
	let inter = 0;
	for (const x of a) if (b.has(x)) inter += 1;
	const uni = a.size + b.size - inter;

	return uni === 0 ? 0 : inter / uni;
};

const overlap = (a, b) => {
	if (a.size === 0 && b.size === 0) return 1;
	const min = Math.min(a.size, b.size);
	if (min === 0) return 0;
	let inter = 0;
	for (const x of a) if (b.has(x)) inter += 1;

	return inter / min;
};

// How many shared properties also agree on canonical type (memoised views).
const typeAgreement = (A: EntityView, B: EntityView) => {
	let shared = 0;
	let agree = 0;
	for (const [name, type] of A.typeMap) {
		if (B.typeMap.has(name)) {
			shared += 1;
			if (typesAgree(type, B.typeMap.get(name))) agree += 1;
		}
	}

	return shared === 0 ? 1 : agree / shared;
};

// Brand/discriminant properties: a boolean-literal-typed field (`x: true`)
// exists to make a type *nominally* distinct — it is identity, not data. When
// two entities carry DIFFERENT brand sets, they are intentionally distinct
// nominal types, so the overlap of their remaining data fields is a poor
// "duplicate" proxy. Returns false only when both sides carry the exact same
// set of brands (which may be empty).
const brandsDiffer = (A: EntityView, B: EntityView) => {
	const ba = A.brands;
	const bb = B.brands;
	if (ba.size === 0 && bb.size === 0) return false;
	if (ba.size === 0 || bb.size === 0) return true;
	for (const x of ba) if (!bb.has(x)) return true;
	for (const x of bb) if (!ba.has(x)) return true;

	return false;
};

// Fraction of shared property names whose canonical type is a generic
// placeholder (no verified type). Returns 0 when there are no shared names.
const genericShare = (A: EntityView, B: EntityView) => {
	let shared = 0;
	let generic = 0;
	for (const [name, type] of A.typeMap) {
		if (B.typeMap.has(name)) {
			shared += 1;
			if (GENERIC_TYPES.has(type) || GENERIC_TYPES.has(B.typeMap.get(name))) generic += 1;
		}
	}

	return shared === 0 ? 0 : generic / shared;
};

const score = (a, b, opts: any = {}) => {
	const ignored = ignoredOf(opts.ignoredMembers);
	const T = { ...DEFAULT_TUNING.properties, ...(opts.tuning || {}) };
	const va = viewOf(a, ignored);
	const vb = viewOf(b, ignored);
	const A = va.names;
	const B = vb.names;
	const hasEvidence = A.size > 0 || B.size > 0;
	// No evidence when neither entity declares any (non-ignored) properties — the
	// signal cannot discriminate the pair, so it scores 0 (not a neutral 1.0) and the
	// decision-maker redistributes its weight.
	if (!hasEvidence) {
		return {
			score: 0,
			hasEvidence: false,
			evidence: { jaccard: 0, overlap: 0, typeAgreement: 0, aCount: 0, bCount: 0 },
		};
	}
	const j = jaccard(A, B);
	const o = overlap(A, B);
	const t = typeAgreement(va, vb);
	const g = genericShare(va, vb);
	// Name overlap is discounted proportionally to the fraction of shared names
	// whose canonical types disagree, so the score stays a continuous scale.
	const nameOverlap = T.jaccardWeight * j + T.overlapWeight * o;
	let value = nameOverlap * (1 - T.typeDiscount * (1 - t));
	// Small-shape discount: when the union of property names is tiny, full
	// overlap is almost certain for unrelated records, so the 1.00 ceiling is
	// not a meaningful "identical" — pull it down a touch instead.
	let inter = 0;
	for (const x of A) if (B.has(x)) inter += 1;
	const union = A.size + B.size - inter;
	if (union < T.smallShapeUnion && value > 0)
		value *= 1 - T.smallShapeDiscount * ((T.smallShapeUnion - union) / T.smallShapeUnion);
	// Generic-shape discount: when most shared names carry only unverified
	// placeholder types, name agreement alone is weak evidence — pull the score
	// down proportionally so same-shape un-annotated literals stay off 1.00.
	// However, a FULLY identical shape (jaccard=1, overlap=1, typeAgreement=1)
	// is a copy-paste by definition — the shapes are byte-for-byte the same
	// regardless of whether types are verified — so the discount never applies
	// to it, whether the twins live in one file or two.
	const fullyIdentical = j >= 1 && o >= 1 && t >= 1;
	if (g > 0 && value > 0 && !fullyIdentical) value *= 1 - T.genericShapeDiscount * g;
	// Single-shared-name discount: one shared field is too little to call the
	// shapes similar (see SINGLE_SHARED_DISCOUNT).
	if (inter === 1 && value > 0) value *= T.singleSharedDiscount;
	// Tiny-shape discount: when both entities' ENTIRE body is a handful of
	// fields (counted before anything is ignored) AND neither carries methods,
	// full overlap is nearly certain for unrelated records, so the score is
	// halved (see TINY_SHAPE_DISCOUNT). Gated on the pre-ignore count so a
	// genuine three-field shape that ignores one member keeps full strength,
	// and on the absence of methods so a real two-field CLASS (whose behavior
	// gives it identity beyond its data shape) is not penalized.
	const aTotal = va.total;
	const bTotal = vb.total;
	const aMethods = (a.methods || []).length;
	const bMethods = (b.methods || []).length;
	if (aTotal <= T.tinyShapeMaxFields && bTotal <= T.tinyShapeMaxFields && aMethods === 0 && bMethods === 0 && value > 0)
		value *= T.tinyShapeDiscount;
	// Nominal-brand discount: when the two entities carry DIFFERENT brand /
	// discriminant properties (boolean-literal fields like `__range: true`),
	// they are intentionally distinct nominal types, so shared data fields are
	// weak duplicate evidence — pull the score down (see brandsDiffer).
	const differ = brandsDiffer(va, vb);
	if (differ && value > 0) value *= 1 - T.brandDiscount;

	return {
		score: value,
		hasEvidence,
		evidence: {
			jaccard: round(j),
			overlap: round(o),
			typeAgreement: round(t),
			genericShare: round(g),
			aCount: A.size,
			bCount: B.size,
			inter,
			union,
			aTotal,
			bTotal,
			brandsDiffer: differ,
		},
	};
};

const round = (n) => Math.round(n * 1000) / 1000;

export { score, entityNameSet, sharedTypeNames, ignoredOf };
