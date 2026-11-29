import type { ThemeInterface } from "@md-code/styles/types";
import type { EdgeKind } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

/**
 * The graph's presentation chrome, resolved ONCE from the nearest `@md` contract
 * theme (README §2/§3.4). The styled pieces never branch on `colors.status?.[key]`
 * or read a zone-only key themselves — an absent property is simply `undefined`
 * here in plain JavaScript, and the RESULT is handed down as a transient prop.
 *
 * The status keys reuse the zone-chrome idiom (§3.4): `edge` is the hairline
 * ink, `dim`/`faint` the two caption inks. A provider without them falls back to
 * the base pair, so the graph renders on ANY theme.
 */
export interface GraphChrome {
	/** `status.edge.background ?? sectionContent` — the frame/hairline ink. */
	readonly edge: string;
	/** `status.dim.content ?? sectionContent` — the softer caption ink. */
	readonly dim: string;
	/** `status.faint.content ?? sectionContent` — the faintest caption ink. */
	readonly faint: string;
	/** `status.unique.content ?? status.added.content ?? sectionContent` — the
	 *  "via" (alternative reach) ink on the arrow pill. */
	readonly via: string;
	/** `status.changed.content ?? highlighted` — the "same instance" accent. */
	readonly same: string;
	/** `status.failed.content ?? status.error.content ?? highlighted` — a finding
	 *  (broken) arrow's ink. */
	readonly broken: string;
	/** The canvas surface (the base `section` pair). */
	readonly canvas: string;
	/** The panel/pill surface above the canvas (the base `overlay`). */
	readonly panel: string;
	/** The default box fill (the layer above the canvas). */
	readonly fill: string;
	/** The accent wash/ink (`highlighted`), used for the active box. */
	readonly accent: string;
}

/** Resolves the graph chrome from the nearest contract theme. Pure. */
export const chromeOf = (theme: ThemeInterface): GraphChrome => ({
	edge: theme.colors.status?.edge?.background ?? theme.colors.sectionContent,
	dim: theme.colors.status?.dim?.content ?? theme.colors.sectionContent,
	faint: theme.colors.status?.faint?.content ?? theme.colors.sectionContent,
	via: theme.colors.status?.unique?.content ?? theme.colors.status?.added?.content ?? theme.colors.sectionContent,
	same: theme.colors.status?.changed?.content ?? theme.colors.highlighted,
	broken: theme.colors.status?.failed?.content ?? theme.colors.status?.error?.content ?? theme.colors.highlighted,
	canvas: theme.colors.section,
	panel: theme.colors.overlay,
	fill: theme.colors.overlay,
	accent: theme.colors.highlighted,
});

/** The resolved colours for the edges: one per kind, plus the broken ink. */
export interface EdgeColors {
	/** The kind key → resolved colour record (for the arrowhead markers). */
	readonly colors: Readonly<Record<string, string>>;
	/** One kind key → its colour (a neutral fallback when it has no tone). */
	readonly colorOf: (kind: string) => string;
	/** A finding (broken) arrow's ink. */
	readonly broken: string;
}

/**
 * Maps each kind to a STATUS TONE: `edgeKinds` gives the vocabulary (key → tone
 * key), the nearest theme's `colors.status` gives the pair, and the drawing uses
 * `content` as the edge ink. A kind with no tone (or a theme without that key)
 * falls back to the zone's `dim`. Pure — a new kind is a new `EdgeKind` entry.
 */
export const edgeColorsOf = (
	theme: ThemeInterface,
	edgeKinds: readonly EdgeKind[],
	chrome: GraphChrome,
): EdgeColors => {
	const byKey = new Map(edgeKinds.map((k) => [k.key, k] as const));
	const resolve = (kind: string): string => {
		const tone = byKey.get(kind)?.tone;
		const pair = tone ? theme.colors.status?.[tone] : undefined;
		return pair?.content ?? chrome.dim;
	};
	const colors = Object.fromEntries(edgeKinds.map((k) => [k.key, resolve(k.key)]));
	return { colors, colorOf: resolve, broken: chrome.broken };
};

/** The colours one node box needs, resolved from the theme. Pure. */
export interface NodeColors {
	readonly fill: string;
	readonly stroke: string;
	readonly activeFill: string;
	readonly activeStroke: string;
	readonly text: string;
	readonly dim: string;
	readonly faint: string;
}

/** The box palette, resolved once from the theme + chrome. Pure. */
export const nodeColorsOf = (theme: ThemeInterface, chrome: GraphChrome): NodeColors => ({
	fill: chrome.fill,
	stroke: chrome.edge,
	activeFill: theme.colors.highlighted,
	activeStroke: theme.colors.highlighted,
	text: theme.colors.sectionContent,
	dim: chrome.dim,
	faint: chrome.faint,
});
