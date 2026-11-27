"use strict";

import { pipe, map, filter } from "remeda";

// ---------------------------------------------------------------------------
// Type-name canonicalization: rename generic type params to T0, T1, … and
// collapse whitespace / punctuation spacing so two signatures that differ only
// by the chosen generic name or formatting compare equal.
// ---------------------------------------------------------------------------

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const genericRenameMap = (typeParams) => {
	const out = {};
	(typeParams || []).forEach((tp, i) => {
		const name = typeof tp === "string" ? tp : tp && tp.name;
		if (name) out[name] = `T${i}`;
	});
	return out;
};

const normalizeTypeText = (text, rename) =>
	pipe(
		String(text || ""),
		(s) =>
			Object.entries(rename).reduce<any>(
				(out, [from, to]) => (from ? out.replace(new RegExp(`\\b${escapeRe(from)}\\b`, "g"), to) : out),
				s,
			),
		(s) => s.replace(/\s+/g, " ").replace(/\s*([<>,()|&?:=])\s*/g, "$1"),
		(s) => s.trim(),
	);

// ── PARAMETER / RETURN ROLES ───────────────────────────────────────────────
//
// A coarse, name-independent classification of a type so `parseDate(a, b)` and
// `parseDate(x, y)` with the same shapes match. The classification reads the
// STRUCTURED type tree the type checker produced (`typeNodeOf`), never the type
// TEXT: `Record<string, unknown>` is an object because the checker says it is an
// object, not because a regex found the word "record". There is no substring
// test anywhere — the node kind is the fact.
//
// Order is the node kind itself (a union IS a union; an array IS an array), so
// the old "union first, then primitive, then array" ordering is preserved by the
// shape of the tree instead of by the order of `if`s over a string.
const roleOf = (typeNode) => {
	if (!typeNode) return "any";
	switch (typeNode.kind) {
		case "union":
			return "union";
		case "array":
			return "array";
		case "object":
			return "object";
		case "fn":
			return "fn";
		case "generic": {
			// A generic reference is an object (`Map`, `Record`, `Promise`) unless it
			// is an array-like application.
			const name = String(typeNode.name ?? "").toLowerCase();

			return name === "array" || name === "readonlyarray" ? "array" : "object";
		}
		case "named": {
			// An opaque reference classifies by the symbol the checker resolved. `Date`
			// keeps its own role (the corpus reads it); any other interface/class is
			// an opaque `expr`.
			const name = String(typeNode.name ?? "").toLowerCase();
			if (name === "date") return "date";

			return "expr";
		}
		case "primitive": {
			const name = String(typeNode.name ?? "any");

			return name === "any" || name === "unknown" ? "any" : name;
		}
		default:
			return "any";
	}
};

// ---------------------------------------------------------------------------
// Shape hash: a stable, order-sensitive fingerprint of the parameter roles plus
// the return role. Two functions with the same shape hash have structurally
// identical signatures even if the concrete type names differ.
// ---------------------------------------------------------------------------

const shapeHash = (roles, returnRole) => `${roles.join(",")}::${returnRole}`;

// ---------------------------------------------------------------------------
// buildSignature(descriptor) → Group-1 candidate fields
// ---------------------------------------------------------------------------

const buildSignature = (descriptor) => {
	const rename = genericRenameMap(descriptor.typeParams || []);

	const params = pipe(
		descriptor.params || [],
		map((p) => {
			const type = normalizeTypeText(p.type, rename);
			return {
				name: p.name,
				type,
				// The STRUCTURED tree beside the display text: the deep comparison and
				// the role both read it.
				typeNode: p.typeNode ?? null,
				role: roleOf(p.typeNode),
				hasDefault: !!p.hasDefault,
				isRest: !!p.isRest,
				isOptional: !!p.isOptional,
			};
		}),
	);

	const type = normalizeTypeText(descriptor.returnType, rename) || "?";

	// ONE entity for the return: the declared type, the role that type falls into (the
	// same `roleOf` the parameters use) and the values the body actually returns.
	// `returnRole`/`returnValues` were the same thing split in three fields.
	const returns = {
		type,
		typeNode: descriptor.returnTypeNode ?? null,
		role: roleOf(descriptor.returnTypeNode),
		// DISPLAY FIELDS are carried through, never read by a score: `text` and the
		// expression's coordinates let the report highlight WHAT is compared inside a
		// return. Missing on hand-built fixtures, so every one defaults.
		values: (descriptor.returnValues ?? []).map((value) => ({
			role: value.role,
			shape: value.shape,
			type: value.type ?? "",
			typeNode: value.typeNode ?? null,
			line: value.line ?? null,
			text: value.text ?? "",
			expressionLine: value.expressionLine ?? value.line ?? null,
			column: value.column ?? null,
			endLine: value.endLine ?? value.line ?? null,
			columnEnd: value.columnEnd ?? null,
		})),
	};

	const roles = params.map((p) => p.role);
	const signatureKey = `${params.map((p) => p.type).join("|")}::${type}`;

	return {
		name: descriptor.name,
		params,
		returns,
		shapeHash: shapeHash(roles, returns.role),
		signatureKey,
		typeParams: descriptor.typeParams || [],
		flags: descriptor.flags || {},
	};
};

export { buildSignature, normalizeTypeText, roleOf, shapeHash, genericRenameMap };
