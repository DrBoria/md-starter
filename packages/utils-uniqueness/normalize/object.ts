"use strict";

// ── DEEP TYPE COMPARISON ────────────────────────────────────────────────────
//
// One comparator for every place two types are compared: a returned VALUE, a
// parameter's type, a declared return type. The two types arrive as the
// STRUCTURED trees `typeNodeOf` (playgrounds/typescript) builds from the type
// checker's own `Type` — never as parsed text. A tree is one of:
//
//   { kind: "primitive", name }            string, number, any, unknown, …
//   { kind: "object", members: { name: node } }   every property AND method
//   { kind: "array", element: node }       T[] / Array<T> / tuple elements
//   { kind: "union", members: [node] }     order-insensitive
//   { kind: "generic", name, args: [node] } Record/Map/Promise/…
//   { kind: "fn", params: [node], returns: node }
//   { kind: "named", name }                an opaque interface/class reference
//
// The result is 1 (deep-equal), 0.5 (one side is `any`/`unknown`, so nothing can
// be confirmed or refuted) or 0 (different). The rules are the same at every
// depth, so a returned array of objects compares element by element, and each
// object in it is compared with its counterpart.

const Same = 1;
const Weak = 0.5;
const None = 0;

/** `any`/`unknown` on either side leaves the shape unconfirmed: a weak match. */
const isOpaque = (node) => node && node.kind === "primitive" && (node.name === "any" || node.name === "unknown");

/**
 * Deep comparison of two structured type trees → 1 | 0.5 | 0.
 *
 * An object NEVER matches an array or a primitive: the checker says which shape a
 * value is, and two different shapes are two different values.
 */
const compareObjects = (left, right) => {
	if (!left && !right) return Same;
	if (!left || !right) return None;
	// `any`/`unknown` cannot confirm or refute a shape. When BOTH sides are the same
	// opaque type they are trivially equal (`unknown` matches `unknown`); when one
	// side is opaque the shape is unconfirmed, so the match is weak.
	const leftOpaque = isOpaque(left);
	const rightOpaque = isOpaque(right);
	if (leftOpaque && rightOpaque) return left.name === right.name ? Same : Weak;
	if (leftOpaque || rightOpaque) return Weak;

	switch (left.kind) {
		case "primitive": {
			if (right.kind !== "primitive") return None;

			return left.name === right.name ? Same : None;
		}
		case "named": {
			// An opaque reference compares by name, case-insensitively (a type and
			// its spelling share a name).
			if (right.kind !== "named") return None;

			return String(left.name).toLowerCase() === String(right.name).toLowerCase() ? Same : None;
		}
		case "object": {
			if (right.kind !== "object") return None;
			const a = left.members ?? {};
			const b = right.members ?? {};
			const aKeys = Object.keys(a);
			const bKeys = Object.keys(b);
			// An extra (or missing) property on either side is a different shape.
			if (aKeys.length !== bKeys.length) return None;
			let result: number = Same;
			for (const key of aKeys) {
				if (!Object.prototype.hasOwnProperty.call(b, key)) return None;
				const member = compareObjects(a[key], b[key]);
				if (member === None) return None;
				if (member === Weak) result = Weak;
			}

			return result;
		}
		case "array": {
			if (right.kind !== "array") return None;
			const element = compareObjects(left.element, right.element);

			return element === Weak ? Weak : element;
		}
		case "union": {
			if (right.kind !== "union") return None;
			const leftMembers = left.members ?? [];
			const rightMembers = right.members ?? [];
			// A union matches another when every member has a counterpart and vice
			// versa — the ORDER of a union means nothing.
			if (leftMembers.length !== rightMembers.length) return None;
			let result: number = Same;
			const usedRight = new Set();
			for (const member of leftMembers) {
				let best = None;
				let bestAt = -1;
				for (let at = 0; at < rightMembers.length; at += 1) {
					if (usedRight.has(at)) continue;
					const score = compareObjects(member, rightMembers[at]);
					if (score > best) {
						best = score;
						bestAt = at;
					}
				}
				if (best === None) return None;
				usedRight.add(bestAt);
				if (best === Weak) result = Weak;
			}

			return result;
		}
		case "generic": {
			if (right.kind !== "generic") return None;
			if (String(left.name).toLowerCase() !== String(right.name).toLowerCase()) return None;
			const leftArgs = left.args ?? [];
			const rightArgs = right.args ?? [];
			if (leftArgs.length !== rightArgs.length) return None;
			let result: number = Same;
			for (let at = 0; at < leftArgs.length; at += 1) {
				const arg = compareObjects(leftArgs[at], rightArgs[at]);
				if (arg === None) return None;
				if (arg === Weak) result = Weak;
			}

			return result;
		}
		case "fn": {
			if (right.kind !== "fn") return None;
			const leftParams = left.params ?? [];
			const rightParams = right.params ?? [];
			if (leftParams.length !== rightParams.length) return None;
			let result: number = Same;
			for (let at = 0; at < leftParams.length; at += 1) {
				const param = compareObjects(leftParams[at], rightParams[at]);
				if (param === None) return None;
				if (param === Weak) result = Weak;
			}
			const returns = compareObjects(left.returns, right.returns);
			if (returns === None) return None;
			if (returns === Weak) result = Weak;

			return result;
		}
		default:
			return None;
	}
};

export { compareObjects };
