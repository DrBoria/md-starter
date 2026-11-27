import { createContext, useContext, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";
import { useTheme } from "styled-components";
import type { ThemeInterface, ThemeStatusKeys } from "@md/styles/types";
import type { BoardProps, ResolvedConfig } from "./types.js";
import { resolveConfig } from "@md-code/sections/default/data-display/CodeDiff/config.js";
import { makeEmitter } from "./events.js";
import type { Emitter } from "./events.js";
import { useBoardState } from "./hooks/state.js";
import type { BoardStateApi } from "./hooks/state.js";
import { chromeOf } from "./chrome.js";
import type { BoardChrome } from "./chrome.js";
import { mergeBoard } from "@md-code/sections/default/data-display/CodeDiff/columns/merge.js";

/** A shared empty tone map, so an omitted `tones` prop never re-creates one. */
const EMPTY_TONES: Readonly<Record<string, ThemeStatusKeys>> = {};

/**
 * The composition context: resolved config + theme + tone map + state + emitter.
 * Every feature reads what it needs from here; nothing reaches into a sibling's
 * state.
 */
export interface BoardContextValue {
	readonly config: ResolvedConfig;
	/** The nearest `@md` contract theme (README §5) — the board installs none. */
	readonly theme: ThemeInterface;
	/** Data tone key → theme `colors.status` key (identity when omitted). */
	readonly tones: Readonly<Record<string, ThemeStatusKeys>>;
	/** The board chrome resolved from `theme` (status inks + layer stops). */
	readonly chrome: BoardChrome;
	readonly state: BoardStateApi;
	readonly emit: Emitter["emit"];
	readonly props: BoardProps;
}

const BoardContext = createContext<BoardContextValue | null>(null);

export const useBoard = (): BoardContextValue => {
	const value = useContext(BoardContext);
	if (value === null) throw new Error("code-diff: useBoard must be used inside <Board>");
	return value;
};

/** Exposes the nearest contract theme, resolved config, tone map and the
 *  controlled state/emitter through context to every feature. The board does
 *  NOT install a `ThemeProvider` of its own: the palette is the nearest one
 *  (a consumer wraps the board; the section nests `codeBoard`). */
export const BoardProvider = ({ props, children }: { props: BoardProps; children: ReactNode }): ReactElement => {
	const config = useMemo(() => resolveConfig(props.config), [props.config]);
	const theme = useTheme();
	const tones = props.tones ?? EMPTY_TONES;
	const chrome = useMemo(() => chromeOf(theme), [theme]);
	const emitter = useMemo(() => makeEmitter(props.events), [props.events]);
	const state = useBoardState(props.state, props.reveal ?? false, emitter.emit);
	// THE MERGE LAW is applied once at the composition boundary: every feature
	// below sees the SAME merged columns and the SAME ribbons remapped onto them.
	// The pure law lives in `columns/merge.ts`; nothing here reimplements it.
	const display = useMemo(() => mergeBoard(props.columns, props.ribbons ?? []), [props.columns, props.ribbons]);
	const displayProps = useMemo<BoardProps>(
		() => ({ ...props, columns: display.columns, ribbons: display.ribbons }),
		[props, display],
	);
	const value = useMemo<BoardContextValue>(
		() => ({ config, theme, tones, chrome, state, emit: emitter.emit, props: displayProps }),
		[config, theme, tones, chrome, state, emitter, displayProps],
	);

	return <BoardContext.Provider value={value}>{children}</BoardContext.Provider>;
};
