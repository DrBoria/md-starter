import { createContext, useContext, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";
import { ThemeProvider } from "styled-components";
import type { DefaultTheme } from "styled-components";
import type { BoardProps, ResolvedConfig } from "./types.js";
import type { SurfaceTheme, Theme } from "@md/sections/default/data-display/CodeDiff/styles/types.js";
import { resolveTheme } from "@md/sections/default/data-display/CodeDiff/styles/default.js";
import { resolveConfig } from "@md/sections/default/data-display/CodeDiff/config.js";
import { makeEmitter } from "./events.js";
import type { Emitter } from "./events.js";
import { useBoardState } from "./hooks/state.js";
import type { BoardStateApi } from "./hooks/state.js";

/**
 * The composition context: resolved config + theme + state + emitter. Every
 * feature reads what it needs from here; nothing reaches into a sibling's state.
 */
export interface BoardContextValue {
	readonly config: ResolvedConfig;
	readonly theme: Theme;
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

/** Installs the board's derived feature theme and exposes config/state/emit
 *  through context to every feature. */
export const BoardProvider = ({ props, children }: { props: BoardProps; children: ReactNode }): ReactElement => {
	const config = useMemo(() => resolveConfig(props.config), [props.config]);
	const theme = useMemo(() => resolveTheme(props.theme), [props.theme]);
	const emitter = useMemo(() => makeEmitter(props.events), [props.events]);
	const state = useBoardState(props.state, props.reveal ?? false, emitter.emit);
	const value = useMemo<BoardContextValue>(() => ({ config, theme, state, emit: emitter.emit, props }), [config, theme, state, emitter, props]);

	return (
		<BoardContext.Provider value={value}>
			{/* The board's own FEATURE theme (paper/panel/mono/…), not the @md
			    contract. The section boundary derives it from the contract in
			    styles/from-contract.ts. styled-components types the provider as the
			    augmented `DefaultTheme` (the full @md contract + the optional surface
			    shell — see styled.d.ts); the board supplies only the surface shell, so
			    we step through that declared shell rather than narrowing the contract. */}
			<ThemeProvider theme={theme as Partial<SurfaceTheme> as DefaultTheme}>{children}</ThemeProvider>
		</BoardContext.Provider>
	);
};
