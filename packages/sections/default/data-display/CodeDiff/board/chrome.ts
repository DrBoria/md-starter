import type { ThemeInterface } from "@md-code/styles/types";

/**
 * The board's presentation chrome, resolved ONCE from the nearest `@md`
 * contract theme and shared through context.
 *
 * The styled components must not branch on `colors.status?.[key]` / read
 * `zIndex.board*` themselves: those paths are declared by the board's zone theme
 * (`codeBoard`) but absent from the base theme every other provider also
 * declares, so a styled `??` arm is an absent-provider finding. Resolving the
 * value here — in plain JavaScript, where an absent property is simply
 * `undefined` — and handing the RESULT to the styled pieces as a transient prop
 * keeps every template reading a resolved value.
 *
 * The status keys reuse the board's zone-chrome idiom (README §3.4): `edge` is
 * the hairline/frame ink, `dim`/`faint` the two caption inks, `ribbon` the band
 * wash. The board layers fall back to the base `content` layer when a provider
 * carries no board set.
 */
export interface BoardChrome {
	/** `status.edge.background ?? section` — the hairline/frame ink. */
	readonly edge: string;
	/** `status.dim.content ?? sectionContent` — the softer caption ink. */
	readonly dim: string;
	/** `status.faint.content ?? sectionContent` — the faintest caption ink. */
	readonly faint: string;
	/** `status.ribbon.background ?? "transparent"` — the connector band wash. */
	readonly ribbon: string;
	/** `zIndex.boardSurface ?? zIndex.content` — the backdrop layer. */
	readonly zSurface: number;
	/** `zIndex.boardPlate ?? zIndex.content` — the sticky number gutter. */
	readonly zPlate: number;
	/** `zIndex.boardBadge ?? zIndex.content` — counters / badges / connectors. */
	readonly zBadge: number;
	/** `zIndex.boardAbove ?? zIndex.content` — the floating action slot. */
	readonly zAbove: number;
}

/**
 * One named board layer, falling back to the base `content` layer. `zIndex` is
 * an OPEN `Record<string, number>` in the contract, so a provider that omits a
 * board key yields `undefined` at runtime even though the type says `number`;
 * the cast exposes that `undefined` so the fallback is honest.
 */
const boardZ = (theme: ThemeInterface, key: string): number =>
	(theme.zIndex as Readonly<Record<string, number | undefined>>)[key] ?? theme.zIndex.content;

/** Resolves the board chrome from the nearest contract theme. Pure — returns a
 *  value and mutates nothing. */
export const chromeOf = (theme: ThemeInterface): BoardChrome => ({
	edge: theme.colors.status?.edge?.background ?? theme.colors.section,
	dim: theme.colors.status?.dim?.content ?? theme.colors.sectionContent,
	faint: theme.colors.status?.faint?.content ?? theme.colors.sectionContent,
	ribbon: theme.colors.status?.ribbon?.background ?? "transparent",
	zSurface: boardZ(theme, "boardSurface"),
	zPlate: boardZ(theme, "boardPlate"),
	zBadge: boardZ(theme, "boardBadge"),
	zAbove: boardZ(theme, "boardAbove"),
});
