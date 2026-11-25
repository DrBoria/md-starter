import type { ReactNode } from "react";
import type { Column, Fit, SyncGroup } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Row, RowRef, Token } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { Ribbon } from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
import type { BoardAction } from "@md-code/sections/default/data-display/CodeDiff/components/types.js";
import type { Events } from "./events.js";

/**
 * ── BOARD ──────────────────────────────────────────────────────────────────
 *
 * The composition root's contract. Props stay thin: data (columns / ribbons),
 * one actions array, one events map, one controlled state, one tone map, one
 * config. The palette is NOT a prop: it is the nearest `@md` styled-components
 * `ThemeProvider` (the board reads it through `useTheme()`).
 */

/** The board's interaction state, controlled or internal. */
export interface BoardState {
	/** true = every row shown; false = folded to connected rows. */
	readonly revealed: boolean;
	/** The focused ribbon id (click-to-filter), or null. */
	readonly focusedRibbon: string | null;
	/** Selected rows (staged), independent of focus. */
	readonly selected: readonly RowRef[];
	/** Per-column sort direction. */
	readonly sort: Readonly<Record<string, "asc" | "desc" | null>>;
	/** Per-column filter text. */
	readonly filter: Readonly<Record<string, string>>;
}

export const initialState: BoardState = { revealed: false, focusedRibbon: null, selected: [], sort: {}, filter: {} };

/** Display knobs; every field has a default in config.ts. */
export interface BoardConfig {
	readonly rowHeight?: number;
	readonly bandGap?: number;
	readonly diffContext?: number;
	readonly maxWordTokens?: number;
	readonly fullMount?: number;
	readonly overscan?: number;
	readonly maxHeight?: string;
	readonly boardHeight?: string;
	readonly foldUnconnected?: boolean;
	readonly foldLabel?: (count: number) => string;
	readonly ribbonHeight?: number;
	/** Draw a selection checkbox on every row (the merge "stage" workflow).
	 *  Default false — comparison boards select nothing. */
	readonly selectable?: boolean;
	/** How cramped corridor lanes group into caption blocks. "runs" (default)
	 *  is Algorithm A (windowed key grouping with crowded blocks capped and
	 *  split into one-caption sub-blocks); "off" keeps the historical
	 *  adjacent-only bundling for regression comparison. */
	readonly grouping?: "runs" | "off";
}

/** A custom row renderer plugin. */
export type RowRender = (args: { row: Row; column: Column; index: number; mirrored: boolean }) => ReactNode;

/** A custom column renderer plugin (a new column kind). */
export type ColumnRender = (props: { column: Column }) => ReactNode;

export interface BoardProps {
	readonly columns: readonly Column[];
	readonly ribbons?: readonly Ribbon[];
	readonly corridors?: readonly (number | undefined)[];
	readonly sync?: readonly SyncGroup[];
	readonly fit?: Fit;
	/**
	 * Maps the DATA's semantic tone keys to the THEME's `colors.status` keys.
	 * Identity when omitted: a data tone `same` reads `status.same`. Pass it when
	 * the data vocabulary differs from the theme's (e.g. `same → duplicate`).
	 */
	readonly tones?: Readonly<Record<string, string>>;
	readonly config?: BoardConfig;
	readonly actions?: readonly BoardAction[];
	readonly events?: Events;
	/** Controlled state; omit to let the board own it internally. */
	readonly state?: Partial<BoardState>;
	/** Initial reveal when uncontrolled. */
	readonly reveal?: boolean;
	readonly tokenize?: (text: string, column: string) => readonly Token[];
	readonly renderRow?: RowRender;
	readonly renderers?: Readonly<Record<string, ColumnRender>>;
}

/** Resolved config (defaults filled). */
export interface ResolvedConfig extends Required<Omit<BoardConfig, "boardHeight" | "foldLabel">> {
	readonly boardHeight?: string;
	readonly foldLabel: (count: number) => string;
}
