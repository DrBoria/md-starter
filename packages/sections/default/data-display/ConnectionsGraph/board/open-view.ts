// WHERE THE CANVAS OPENS. A drawing opens at 100% (its own size, labels readable)
// at its LEFT-TOP corner, or at the fit-by-width scale when that still reads; `fit`
// is the customer's click. A centred view cuts the first box of the first column,
// which is exactly what a reader takes for a broken drawing.

import type { Box } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";

// Zoom limits: 0.5 = a wide drawing still reads at half size, 40 = a very wide
// drawing still reaches 100% (one graph unit per pixel), the size labels are made at.
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 40;

// The viewport: a scale and the graph-space origin of its top-left corner.
type View = { s: number; x: number; y: number };

// The element's pixel size (the width/height pair a placed box carries).
type Size = Pick<Box, "w" | "h">;

// The opening view: the drawing's LEFT-TOP corner wherever it overflows the canvas,
// centred in the axes it fits.
const startOf = (ask: { s: number; fit: Size; fullW: number; fullH: number }): View => {
	const { s, fit, fullW, fullH } = ask;
	const viewW = fit.w / s;
	const viewH = fit.h / s;
	return { s, x: fullW > viewW ? 0 : (fullW - viewW) / 2, y: fullH > viewH ? 0 : (fullH - viewH) / 2 };
};

// The scale the canvas OPENS at: 100%, unless the whole width still reads at half
// size or better — then the width wins, every column is visible and the height
// scrolls. `start: "fit"` keeps the whole-drawing opening for a consumer that wants it.
const openScale = (ask: { box: Size; fit: Size; fullW: number; start?: "natural" | "fit" }): number => {
	const { box, fit, fullW, start } = ask;
	if (start === "fit" || !box.w || !fullW) return 1;
	const natural = fit.w / box.w;
	const width = fit.w / fullW;
	const pick = width < natural && width >= ZOOM_MIN ? width : natural;
	return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pick));
};

export { startOf, openScale, ZOOM_MIN, ZOOM_MAX };
export type { View, Size };
