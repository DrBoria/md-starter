import { useMemo } from "react";
import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { ThemeInterface, ThemeStatusKeys } from "@md/styles/types";

/**
 * ── THE ONE SOURCE OF TONE ─────────────────────────────────────────────────
 *
 * All tone logic lives in the ribbon feature. A row may state its own semantic
 * key; a ribbon states its key; the colour itself ALWAYS comes from the nearest
 * `@md` contract theme's `colors.status` map (README §3.4) — the board invents
 * no hue. Hover never changes the hue: the focused chain is painted in the key's
 * single `hot` shade, uniformly.
 *
 * A data tone key is mapped to a theme status key through the board's `tones`
 * prop (identity when omitted). The four channels mirror `StatusPair`:
 *
 * | channel | source                                         |
 * |---------|------------------------------------------------|
 * | `fill`  | `pair.background` (else the zone's `ribbon`)   |
 * | `hot`   | `pair.hot ?? pair.content ?? fill`             |
 * | `text`  | `pair.content` (caption ink; absent when the key is absent) |
 * | `paint` | `pair.paint ?? theme.colors.highlighted`       |
 */

/** One tone key resolved to the four contract channels the board paints with. */
export interface ToneColor {
	/** The standing fill: row wash AND ribbon, one continuous band. */
	readonly fill: string;
	/** The fill of the ONE chain under the pointer (uniform for the whole chain). */
	readonly hot: string;
	/** The caption/explanation ink; absent when the theme declares no such key. */
	readonly text?: string;
	/** The wash behind a standing text mark. */
	readonly paint?: string;
}

export interface ToneApi {
	/** The resolved semantic key of a ribbon (its own, else its rows' unanimous key). */
	readonly toneOf: (ribbon: Ribbon) => string;
	/** The four contract channels of a (data) tone key, from the theme. */
	readonly colorOfKey: (key: string) => ToneColor;
	/** The standing fill of a ribbon. */
	readonly fillOf: (ribbon: Ribbon) => string;
	/** The uniform hot fill of a focused ribbon (same hue, one intensity). */
	readonly hotOf: (ribbon: Ribbon) => string;
}

/** A CSS fill split into its channels and its alpha. */
export interface AlphaSplit {
	/** The fill WITHOUT alpha: `rgb(r, g, b)` (or the untouched input). */
	readonly color: string;
	readonly alpha: number;
}

const RGBA_RE = /^rgba?\(([^()]*)\)$/i;

/**
 * ── ONE ALPHA PER GROUP ────────────────────────────────────────────────────
 *
 * The theme hands a fill as ONE string (`rgba(...)`). A block paints its body
 * and all of its sleeves inside ONE compositing group, so the alpha must move
 * from the paint to the GROUP: shapes inside then render opaque (merging into
 * one silhouette) and the alpha is applied once to that silhouette — a
 * crossing never darkens. Pure string parsing: no DOM, no canvas, no second
 * source of truth for the alpha (the theme already decided it).
 */
export const splitAlpha = (fill: string): AlphaSplit => {
	const value = fill.trim();
	if (value.toLowerCase() === "transparent") return { color: value, alpha: 0 };
	const body = RGBA_RE.exec(value)?.[1];
	if (body === undefined) return { color: fill, alpha: 1 };
	const channels = body.split(",").map((part) => part.trim());
	if (channels.length !== 3 && channels.length !== 4) return { color: fill, alpha: 1 };
	if (channels.some((part) => part.length === 0)) return { color: fill, alpha: 1 };
	const [red, green, blue, opacity] = channels;
	if (red === undefined || green === undefined || blue === undefined) return { color: fill, alpha: 1 };
	const alpha = opacity === undefined ? 1 : Number(opacity);
	const numbers = [red, green, blue].map(Number);
	if (numbers.some((channel) => !Number.isFinite(channel)) || !Number.isFinite(alpha)) return { color: fill, alpha: 1 };
	return { color: `rgb(${red}, ${green}, ${blue})`, alpha };
};

/** A ribbon's rows' unanimous tone, or null when they disagree (or are silent). */
const unanimousTone = (ribbon: Ribbon, rowTone: ReadonlyMap<string, string>): string | null => {
	let seen: string | null = null;
	for (const end of ribbon.ends ?? []) {
		for (const id of end.rows ?? []) {
			const tone = rowTone.get(`${end.column}::${String(id)}`);
			if (tone === undefined) continue;
			if (seen !== null && seen !== tone) return null;
			seen = tone;
		}
	}
	return seen;
};

/** Resolve a data tone key against the contract: the zone's status pair, or its
 *  chrome ribbon when the theme declares no such key (the historic fallback). */
const toneColorOf = (
	theme: ThemeInterface,
	tones: Readonly<Record<string, ThemeStatusKeys>>,
	key: string,
): ToneColor => {
	const statusKey = tones[key] ?? key;
	const pair = theme.colors.status?.[statusKey];
	const fallbackFill = theme.colors.status?.ribbon?.background ?? "transparent";
	if (pair === undefined) return { fill: fallbackFill, hot: fallbackFill, paint: theme.colors.highlighted };
	const fill = pair.background;
	return {
		fill,
		hot: pair.hot ?? pair.content ?? fill,
		text: pair.content,
		paint: pair.paint ?? theme.colors.highlighted,
	};
};

export const useRibbonTone = (
	ribbons: readonly Ribbon[],
	columns: readonly Column[],
	theme: ThemeInterface,
	tones: Readonly<Record<string, ThemeStatusKeys>>,
): ToneApi => {
	const rowTone = useMemo(() => {
		const map = new Map<string, string>();
		for (const column of columns)
			for (const row of column.rows ?? [])
				if (row.tone !== undefined) map.set(`${column.id}::${String(row.id)}`, row.tone);
		return map;
	}, [columns]);

	return useMemo(() => {
		const toneOf = (ribbon: Ribbon): string => unanimousTone(ribbon, rowTone) ?? ribbon.tone ?? "duplicate";
		const colorOfKey = (key: string): ToneColor => toneColorOf(theme, tones, key);
		return {
			toneOf,
			colorOfKey,
			fillOf: (ribbon) => colorOfKey(toneOf(ribbon)).fill,
			hotOf: (ribbon) => colorOfKey(toneOf(ribbon)).hot,
		};
	}, [ribbons, rowTone, theme, tones]);
};
