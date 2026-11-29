// ZOOM AND PAN. The canvas is a VIEWPORT onto the graph: the `viewBox` is the
// rectangle of graph space on screen. Zooming shrinks it, panning moves it, so
// labels and gaps scale together. A drawing opens at 100% at its LEFT-TOP corner,
// or at the fit-by-width scale when that still reads; `fit` is the customer's click.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { startOf, openScale, ZOOM_MIN, ZOOM_MAX } from "./open-view";
import type { View, Size } from "./open-view";

const ZOOM_STEP = 1.35;

// The graph rectangle that fits the whole drawing at the element's aspect ratio.
const fitOf = (box: Size, fullW: number, fullH: number): Size => {
	const ratio = box.w && box.h ? box.h / box.w : 0;
	const w = ratio ? Math.max(fullW, fullH / ratio) : fullW;
	return { w, h: ratio ? w * ratio : fullH };
};

// A viewport wider than the drawing stays centred, otherwise inside — one clamp.
const clampOf = (ask: { view: View; viewW: number; viewH: number; fullW: number; fullH: number }): View => {
	const { view, viewW, viewH, fullW, fullH } = ask;
	return {
		s: view.s,
		x: Math.min(Math.max(view.x, Math.min(0, fullW - viewW)), Math.max(0, fullW - viewW)),
		y: Math.min(Math.max(view.y, Math.min(0, fullH - viewH)), Math.max(0, fullH - viewH)),
	};
};

type ZoomPan = {
	zoom: View;
	fit: Size;
	/** Pixels per graph unit: 1 = labels are read at their own size. */
	scale: number;
	setSvgEl: (el: SVGSVGElement | null) => void;
	panning: boolean;
	centred: (s: number) => View;
	setZoom: (v: View | ((v: View) => View)) => void;
	zoomAt: (factor: number, clientX: number, clientY: number) => void;
	zoomCentre: (factor: number) => void;
	onPointerDown: (event: ReactPointerEvent<SVGSVGElement>) => void;
	onPointerMove: (event: ReactPointerEvent<SVGSVGElement>) => void;
	onPointerUp: () => void;
};

type Drag = { x: number; y: number; vx: number; vy: number; moved: boolean };

// Screen pixels → graph units: a drag of half the panel moves half the view.
const panDelta = (ask: {
	d: Drag;
	clientX: number;
	clientY: number;
	rect: DOMRect;
	viewW: number;
	viewH: number;
}): { dx: number; dy: number } => {
	const { d, clientX, clientY, rect, viewW, viewH } = ask;
	return { dx: ((clientX - d.x) / rect.width) * viewW, dy: ((clientY - d.y) / rect.height) * viewH };
};

// The drag-to-pan handlers.
const useDragPan = (ask: {
	zoom: View;
	fit: Size;
	svgEl: SVGSVGElement | null;
	fullW: number;
	fullH: number;
	clampPan: (v: View, w: number, h: number) => View;
	setZoom: (fn: (v: View) => View) => void;
}): {
	panning: boolean;
	onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => void;
	onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => void;
	onPointerUp: () => void;
} => {
	const { zoom, fit, svgEl, fullW, fullH, clampPan, setZoom } = ask;
	const drag = useRef<Drag | null>(null);
	const [panning, setPanning] = useState(false);

	const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>): void => {
		// Pan whenever the canvas shows less than the whole drawing.
		if (fit.w / zoom.s >= fullW && fit.h / zoom.s >= fullH) return;
		drag.current = { x: event.clientX, y: event.clientY, vx: zoom.x, vy: zoom.y, moved: false };
		event.currentTarget.setPointerCapture?.(event.pointerId);
		setPanning(true);
	};
	// The pan one move produces: the drag's origin minus the pixel delta in graph units.
	const movedView = (d: Drag, event: ReactPointerEvent<SVGSVGElement>, rect: DOMRect): View => {
		const viewW = fit.w / zoom.s;
		const viewH = fit.h / zoom.s;
		const { dx, dy } = panDelta({ d, clientX: event.clientX, clientY: event.clientY, rect, viewW, viewH });
		if (Math.abs(event.clientX - d.x) > 2 || Math.abs(event.clientY - d.y) > 2) d.moved = true;
		return clampPan({ s: zoom.s, x: d.vx - dx, y: d.vy - dy }, viewW, viewH);
	};
	const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>): void => {
		const d = drag.current;
		const rect = svgEl?.getBoundingClientRect();
		const ready = Boolean(d) && Boolean(rect?.width);
		if (ready && d && rect) setZoom(() => movedView(d, event, rect));
	};
	const onPointerUp = (): void => {
		drag.current = null;
		setPanning(false);
	};
	return { panning, onPointerDown, onPointerMove, onPointerUp };
};

const useZoomPan = (ask: { fullW: number; fullH: number; relayoutKey: string; start?: "natural" | "fit" }): ZoomPan => {
	const { fullW, fullH, relayoutKey, start } = ask;
	const [zoom, setZoom] = useState<View>({ s: 1, x: 0, y: 0 });
	const [box, setBox] = useState<Size>({ w: 0, h: 0 });
	const [svgEl, setSvgEl] = useState<SVGSVGElement | null>(null);

	useEffect(() => {
		const el = svgEl;
		if (!el || typeof ResizeObserver === "undefined") return undefined;
		const observer = new ResizeObserver(([entry]) => {
			const r = entry?.contentRect;
			if (r) setBox({ w: r.width, h: r.height });
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [svgEl]);

	// MEMOISED: a fresh `fit` each render would re-fire the effect below and reset the
	// zoom after every interaction — the +/- buttons would look dead.
	const fit = useMemo(() => fitOf(box, fullW, fullH), [box, fullW, fullH]);
	const clampPan = useCallback(
		(view: View, viewW: number, viewH: number): View => clampOf({ view, viewW, viewH, fullW, fullH }),
		[fullW, fullH],
	);
	const centred = useCallback(
		(s: number): View => clampPan({ s, x: (fullW - fit.w / s) / 2, y: (fullH - fit.h / s) / 2 }, fit.w / s, fit.h / s),
		[clampPan, fit, fullW, fullH],
	);

	// A re-laid-out graph is a different drawing: the view opens again (see `startOf`).
	const opening = useMemo(
		() => startOf({ s: openScale({ box, fit, fullW, start }), fit, fullW, fullH }),
		[box, fit, fullW, fullH, start],
	);
	useEffect(() => setZoom(opening), [opening, relayoutKey]);

	// Zoom around a POINT (the cursor): the graph coordinate under it stays under it.
	const zoomAt = useCallback(
		(factor: number, clientX: number, clientY: number): void => {
			const rect = svgEl?.getBoundingClientRect();
			setZoom((view) => {
				const s = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.s * factor));
				if (s === view.s) return view;
				const viewW = fit.w / s;
				const viewH = fit.h / s;
				const u = rect?.width ? (clientX - rect.left) / rect.width : 0.5;
				const v = rect?.height ? (clientY - rect.top) / rect.height : 0.5;
				const gx = view.x + u * (fit.w / view.s);
				const gy = view.y + v * (fit.h / view.s);
				return clampPan({ s, x: gx - u * viewW, y: gy - v * viewH }, viewW, viewH);
			});
		},
		[clampPan, fit, svgEl],
	);

	const zoomCentre = useCallback(
		(factor: number): void => {
			const rect = svgEl?.getBoundingClientRect();
			zoomAt(factor, rect ? rect.left + rect.width / 2 : 0, rect ? rect.top + rect.height / 2 : 0);
		},
		[zoomAt, svgEl],
	);

	// A wheel zooms; the listener is native (React's onWheel is passive in some builds).
	useEffect(() => {
		const el = svgEl;
		if (!el) return undefined;
		const onWheel = (event: WheelEvent): void => {
			event.preventDefault();
			zoomAt(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, event.clientX, event.clientY);
		};
		el.addEventListener("wheel", onWheel, { passive: false });
		return () => el.removeEventListener("wheel", onWheel);
	}, [zoomAt, svgEl]);

	const dragPan = useDragPan({ zoom, fit, svgEl, fullW, fullH, clampPan, setZoom });

	// The percentage shows the pixel scale: 1 = one graph unit is one pixel.
	const scale = box.w ? (zoom.s * box.w) / fit.w : zoom.s;

	return { zoom, fit, scale, setSvgEl, centred, setZoom, zoomAt, zoomCentre, ...dragPan };
};

export { useZoomPan, startOf, openScale, ZOOM_MIN, ZOOM_MAX, ZOOM_STEP };
export type { View, ZoomPan };
