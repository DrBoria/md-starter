import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import type { SyncGroup } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import { wireSync } from "@md-code/sections/default/data-display/CodeDiff/surface/scroll.js";

/**
 * Scroll behaviour of the backdrop: repaint on scroll (no re-measure), and tie
 * explicit groups of columns together per requested axis (sync-scroll wires
 * them; this hook only owns the lifecycle).
 */

/** Repaint callback on any pane scroll. The repaint reads the LIVE DOM (the
 *  panes' scrollTop) and commits the backdrop synchronously — no rAF gate, so a
 *  scroll can never leave a ribbon pointing at a stale row position. Browsers
 *  already pace scroll events to the frame cadence, so this is the same work
 *  per frame as the old rAF coalescing, minus the risk that a throttled
 *  (background/embedded) frame callback freezes the ribbons in place. */
export const useScrollRepaint = (root: RefObject<HTMLDivElement | null>, repaint: () => void): void => {
	useLayoutEffect(() => {
		const element = root.current;
		if (!element) return undefined;
		const onScroll = (): void => repaint();
		element.addEventListener("scroll", onScroll, { passive: true, capture: true });
		return () => {
			element.removeEventListener("scroll", onScroll, { capture: true });
		};
	}, [root, repaint]);
};

/** Tie every pane in a group to whichever pane moved, per requested axis. */
export const useSyncedScroll = (root: RefObject<HTMLDivElement | null>, sync: readonly SyncGroup[]): void => {
	useLayoutEffect(() => {
		const element = root.current;
		if (element === null) return undefined;
		return wireSync(element, sync);
	}, [root, sync]);
};
