// ── MATCHING THE TWO SNAPSHOTS ─────────────────────────────────────────────
//
// Rows are matched the way the ENGINE matches nodes: two interactive elements
// (`input` ↔ `button`) correspond fully, otherwise by tag affinity (a `div` and a
// `section` correspond as generic containers, `b` ≡ `strong`), refined by the CSS
// they carry. A pair is shown with its agreement % unless the two tags are
// exactly equal or synonyms — then no number (they ARE the same thing).

import type { ReportSnapshotRow } from "@md-code/sections/default/report/model/types.js";

/** Which snapshot a board draws: the built DOM, the announcement, or the styles. */
export type SnapshotSignal = "structure" | "a11y" | "styles";

/** One matched pair of snapshot rows and how much they correspond. */
export interface SnapshotPair {
	left: ReportSnapshotRow;
	right: ReportSnapshotRow;
	sim: number;
}

// Tag affinity, mirroring normalize/dom.ts: exact = 1, synonyms = 1, two generic
// containers = 0.75, otherwise 0.
const GENERIC = new Set([
	"div",
	"span",
	"section",
	"header",
	"footer",
	"article",
	"aside",
	"nav",
	"main",
	"fieldset",
	"form",
]);
const SYNONYMS = new Map([
	["b", "strong"],
	["strong", "b"],
	["i", "em"],
	["em", "i"],
]);

export const tagAffinity = (a: string | undefined, b: string | undefined): number => {
	const ta = String(a || "").toLowerCase();
	const tb = String(b || "").toLowerCase();
	if (ta === tb) return 1;
	if (SYNONYMS.get(ta) === tb) return 1;
	if (GENERIC.has(ta) && GENERIC.has(tb)) return 0.75;

	return 0;
};

// Interactive elements, mirroring normalize/dom.ts INTERACTIVE_TAGS. The engine
// pairs any two interactive nodes (input ↔ button is the SAME kind of thing — a
// control the user operates), so the board must pair them too or a real
// duplicate (EmailInput ↔ NavToggle) shows an empty screen.
const INTERACTIVE = new Set([
	"a",
	"area",
	"audio",
	"button",
	"details",
	"embed",
	"iframe",
	"input",
	"label",
	"optgroup",
	"option",
	"select",
	"summary",
	"textarea",
	"video",
]);
const interactiveTag = (tag: string | undefined): boolean => INTERACTIVE.has(String(tag || "").toLowerCase());

/** The tags are "the same" (no % shown) when equal or synonyms. */
export const sameTag = (a: string | undefined, b: string | undefined): boolean => tagAffinity(a, b) === 1;

const cssPairs = (css: Readonly<Record<string, string>> | undefined): Set<string> =>
	new Set(Object.entries(css || {}).map(([prop, value]) => `${prop}:${value}`));
const cssJaccard = (a: Readonly<Record<string, string>> | undefined, b: Readonly<Record<string, string>> | undefined): number => {
	const left = cssPairs(a);
	const right = cssPairs(b);
	if (left.size === 0 && right.size === 0) return 1;
	const inter = [...left].filter((pair) => right.has(pair)).length;
	const union = left.size + right.size - inter;

	return union === 0 ? 0 : inter / union;
};

// How much two snapshot rows correspond — the ENGINE's nodeSimilarity shape: two
// interactive elements correspond fully; otherwise tag affinity, blended with CSS
// overlap when either carries styles. (The engine also blends text; the snapshot
// rows carry no element text, so that term is absent here.)
export const rowSim = (a: ReportSnapshotRow, b: ReportSnapshotRow): number => {
	const tag = interactiveTag(a.tag) && interactiveTag(b.tag) ? 1 : tagAffinity(a.tag, b.tag);
	if (tag === 0) return 0;
	const ca = a.css || {};
	const cb = b.css || {};
	if (Object.keys(ca).length === 0 && Object.keys(cb).length === 0) return tag;

	return 0.6 * tag + 0.4 * cssJaccard(ca, cb);
};

// Accessibility correspondence: same role AND same accessible name is a full
// match; same role with a different name is partial; different role is nothing.
const a11ySim = (a: ReportSnapshotRow, b: ReportSnapshotRow): number => {
	const roleA = a.role || "";
	const roleB = b.role || "";
	if (!roleA || !roleB || roleA !== roleB) return 0;
	const nameA = (a.name || "").toLowerCase();
	const nameB = (b.name || "").toLowerCase();
	if (nameA && nameB && nameA === nameB) return 1;
	if (!nameA && !nameB) return 1;

	return 0.6;
};

// A compatibility floor keeps unrelated tags from pairing.
export const MIN_ROW_SIM = 0.5;

/**
 * In-order alignment (LCS-style): each left row takes the next compatible right row
 * in document order, so the root pairs with the root and repeated tags pair by
 * occurrence. A compatibility floor keeps unrelated tags from pairing.
 */
export const matchRows = (
	left: readonly ReportSnapshotRow[],
	right: readonly ReportSnapshotRow[],
	signal: SnapshotSignal,
): SnapshotPair[] => {
	const sim = (a: ReportSnapshotRow, b: ReportSnapshotRow): number => (signal === "a11y" ? a11ySim(a, b) : rowSim(a, b));
	// DP table: best total similarity aligning left[i..] with right[j..] in order.
	const n = left.length;
	const m = right.length;
	const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i -= 1) {
		for (let j = m - 1; j >= 0; j -= 1) {
			const s = sim(left[i] as ReportSnapshotRow, right[j] as ReportSnapshotRow);
			const take = s >= MIN_ROW_SIM ? s + (dp[i + 1]?.[j + 1] ?? 0) : -1;
			dp[i]![j] = Math.max(dp[i + 1]?.[j] ?? 0, dp[i]?.[j + 1] ?? 0, take);
		}
	}
	// Walk the table, emitting the pairs it chose.
	const pairs: SnapshotPair[] = [];
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		const a = left[i] as ReportSnapshotRow;
		const b = right[j] as ReportSnapshotRow;
		const s = sim(a, b);
		if (s >= MIN_ROW_SIM && Math.abs((dp[i]?.[j] ?? 0) - (s + (dp[i + 1]?.[j + 1] ?? 0))) < 1e-9) {
			pairs.push({ left: a, right: b, sim: s });
			i += 1;
			j += 1;
		} else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
			i += 1;
		} else {
			j += 1;
		}
	}

	return pairs;
};
