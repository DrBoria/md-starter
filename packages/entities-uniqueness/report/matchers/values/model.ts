"use strict";

// The VALUES model: the two value trees side by side, node by node.
//
// A closed set of literals (enum / union) is shown as one row per value; a deep
// initializer tree is flattened to one row per leaf path (`colors.bg`,
// `spacing[0]`, …). A renamed copy changes every key, so leaf paths are paired
// the SAME way the matcher scores them: shared keys by name, renamed objects
// POSITIONALLY — otherwise a full-match pair showed zero shared rows.

import { score } from "@md-code/entities-uniqueness/matcher/values.js";
import { leavesOf, sourceText } from "./leaf-paths";
import { ignoredOf } from "@md-code/entities-uniqueness/report/matchers/effective.js";

// One row per value of the union of two closed sets. `left`/`right` carry the
// value TEXT so the view can locate and paint the exact word.
const setRows = (setA, setB) => {
	const bSet = new Set(setB);
	const names = [...new Set([...setA, ...setB])];

	return names.map((value) => {
		const inA = setA.includes(value);
		const inB = bSet.has(value);

		return {
			name: value,
			left: inA ? { text: value } : null,
			right: inB ? { text: value } : null,
			shared: inA && inB,
			same: inA && inB,
		};
	});
};

// Pair two objects' entries: shared keys by name; when (almost) no key is
// shared and the arity agrees, positionally — the matcher's renamed-copy rule.
// Position is a correspondence ONLY for a RENAMED COPY: the values themselves
// must be identical (a renamed copy keeps every value). Two objects whose
// positional values DIFFER (settings vs dashboard) are not a correspondence at
// all — their leaves stand alone as unique (green), never red "value · 50%".
const hasRealValueLeaf = (node) => {
	if (node == null || typeof node !== "object") return false;
	if (node.kind === "primitive" || node.kind === "opaque") return true;
	if (node.kind === "array") return (node.items || []).some(hasRealValueLeaf);
	if (node.kind === "object") return Object.values(node.entries || {}).some(hasRealValueLeaf);

	return false;
};

// The multiset of real leaf value texts of a tree (order-free): a renamed copy
// has the SAME multiset; different content does not.
const valueBag = (node, bag = new Map()) => {
	if (node == null || typeof node !== "object") return bag;
	if (node.kind === "primitive" || node.kind === "opaque") {
		const t = node.kind === "primitive" ? String(node.value) : String(node.text);
		bag.set(t, (bag.get(t) ?? 0) + 1);
		return bag;
	}
	if (node.kind === "array") (node.items || []).forEach((x) => valueBag(x, bag));
	if (node.kind === "object") Object.values(node.entries || {}).forEach((x) => valueBag(x, bag));
	return bag;
};
const sameValues = (a, b) => {
	const A = valueBag(a);
	const B = valueBag(b);
	if (A.size !== B.size) return false;
	for (const [t, n] of A) if (B.get(t) !== n) return false;
	return true;
};

const entryPairs = (a, b, ignored: Set<string>) => {
	const A = a.entries || {};
	const B = b.entries || {};
	// Ignored member names are not compared, so they are removed from BOTH sides
	// before pairing — they never become a row, shared or positional.
	const keysA = Object.keys(A).filter((k) => !ignored.has(k));
	const keysB = Object.keys(B).filter((k) => !ignored.has(k));
	const shared = keysA.filter((k) => Object.prototype.hasOwnProperty.call(B, k));
	if (
		keysA.length === keysB.length &&
		keysA.length > 0 &&
		shared.length * 2 < keysA.length &&
		hasRealValueLeaf(a) &&
		hasRealValueLeaf(b) &&
		sameValues(a, b)
	)
		return keysA.map((k, i) => [k, keysB[i], A[k], B[keysB[i]]]);
	const keys = [...new Set([...keysA, ...keysB])];

	return keys.map((k) => [k, k, A[k] ?? null, B[k] ?? null]);
};

// The first object KEY of a leaf path ('a.b[0]' → 'a') — the member name the
// value belongs to, which is what the ignore list names.
const firstKeyOf = (path: string): string => String(path).split(/[.[]/)[0] ?? "";

// A leaf whose counterpart is an unresolved reference is UNIQUE (green stub):
// it has no value twin, so it is never drawn as a red value pair.
const pushSideLeaves = (side, node, prefix, out, ignored: Set<string>) => {
	const textOf = (leaf) =>
		leaf.kind === "primitive" ? String(leaf.value) : leaf.kind === "function" ? "ƒ" : String(leaf.text);
	const push = (path, text) => {
		if (!text || text === "ƒ") return;
		out.push({
			name: path,
			leftPath: side === "left" ? path : "",
			rightPath: side === "right" ? path : "",
			left: side === "left" ? { text } : null,
			right: side === "right" ? { text } : null,
			shared: false,
			same: false,
		});
	};
	if (node != null && typeof node === "object" && ["primitive", "opaque", "function"].includes(node.kind)) {
		push(prefix, textOf(node));

		return;
	}
	for (const leaf of leavesOf(node)) {
		if (ignored.has(firstKeyOf(leaf.path))) continue;
		push(prefix ? `${prefix}.${leaf.path}` : leaf.path, leaf.text);
	}
};

// Walk two trees together, emitting one row per leaf pair under the LEFT path
// (the display address). Each side keeps its OWN leaf path (`leftPath` /
// `rightPath`) so a renamed copy's links can anchor on the right side's own
// declaration line, not on the left side's key.
const pairLeaves = (a, b, prefix, rightPrefix, out, ignored: Set<string>) => {
	const leaf = (node) =>
		node != null && typeof node === "object" && ["primitive", "opaque", "function"].includes(node.kind);
	const textOf = (node) =>
		node == null
			? null
			: node.kind === "primitive"
				? String(node.value)
				: node.kind === "function"
					? "ƒ"
					: String(node.text);
	// An unresolved reference holds no value: it never pairs. Both sides
	// unresolved → nothing to show; one side unresolved → the real side is a
	// unique row (green stub), never a red value correspondence.
	if (a?.kind === "unresolved" || b?.kind === "unresolved") {
		if (a?.kind !== "unresolved" && a != null) pushSideLeaves("left", a, prefix, out, ignored);
		if (b?.kind !== "unresolved" && b != null) pushSideLeaves("right", b, rightPrefix, out, ignored);

		return out;
	}
	if (leaf(a) || leaf(b) || a == null || b == null) {
		const left = textOf(a);
		const right = textOf(b);
		// A VALUE correspondence is red ONLY when the two value TEXTS are identical.
		// Same key with a different value (title:"Dashboard" vs title:"Settings") is
		// TWO DIFFERENT VALUES, not a 50% copy — each stands alone as unique (green).
		if (left != null && right != null && left !== right) {
			if (left != null) pushSideLeaves("left", a, prefix, out, ignored);
			if (right != null) pushSideLeaves("right", b, rightPrefix, out, ignored);

			return out;
		}
		out.push({
			name: prefix,
			leftPath: prefix,
			rightPath: rightPrefix,
			left: left == null ? null : { text: left },
			right: right == null ? null : { text: right },
			shared: left != null && right != null,
			same: left != null && left === right,
		});

		return out;
	}
	if (a.kind === "array" && b.kind === "array") {
		const len = Math.max((a.items || []).length, (b.items || []).length);
		for (let i = 0; i < len; i += 1)
			pairLeaves(
				(a.items || [])[i] ?? null,
				(b.items || [])[i] ?? null,
				`${prefix}[${i}]`,
				`${rightPrefix}[${i}]`,
				out,
				ignored,
			);

		return out;
	}
	if (a.kind === "object" && b.kind === "object") {
		for (const [ka, kb, va, vb] of entryPairs(a, b, ignored)) {
			pairLeaves(
				va,
				vb,
				prefix ? `${prefix}.${ka}` : ka,
				kb == null ? "" : rightPrefix ? `${rightPrefix}.${kb}` : kb,
				out,
				ignored,
			);
		}

		return out;
	}
	// Different container kinds: each side's leaves stand alone.
	for (const l of leavesOf(a)) {
		if (ignored.has(firstKeyOf(l.path))) continue;
		out.push({
			name: prefix ? `${prefix}.${l.path}` : l.path,
			leftPath: prefix ? `${prefix}.${l.path}` : l.path,
			rightPath: "",
			left: { text: l.text },
			right: null,
			shared: false,
			same: false,
		});
	}
	for (const l of leavesOf(b)) {
		if (ignored.has(firstKeyOf(l.path))) continue;
		out.push({
			name: rightPrefix ? `${rightPrefix}.${l.path}` : l.path,
			leftPath: "",
			rightPath: rightPrefix ? `${rightPrefix}.${l.path}` : l.path,
			left: null,
			right: { text: l.text },
			shared: false,
			same: false,
		});
	}

	return out;
};

const build = (left, right, opts = {}) => {
	if (!left || !right) return null;
	const signal = score(left, right, opts);
	const setA = left.values ?? [];
	const setB = right.values ?? [];
	if (setA.length && setB.length) {
		const rows = setRows(setA, setB);

		return {
			form: "set",
			rows,
			sharedCount: rows.filter((r) => r.shared).length,
			score: signal.score,
			hasEvidence: signal.hasEvidence,
			evidence: signal.evidence,
		};
	}
	const ta = left.valueTree ?? null;
	const tb = right.valueTree ?? null;
	if (ta == null || tb == null)
		return {
			form: null,
			rows: [],
			sharedCount: 0,
			score: signal.score,
			hasEvidence: signal.hasEvidence,
			evidence: signal.evidence,
		};
	const ignored = ignoredOf(opts);
	const rows = pairLeaves(ta, tb, "", "", [], ignored).map((row) => ({
		...row,
		left: row.left == null ? null : { text: sourceText(row.left.text) },
		right: row.right == null ? null : { text: sourceText(row.right.text) },
	}));

	return {
		form: "tree",
		rows,
		leftTree: ta,
		rightTree: tb,
		sharedCount: rows.filter((r) => r.shared).length,
		score: signal.score,
		hasEvidence: signal.hasEvidence,
		evidence: signal.evidence,
	};
};

export { build };
