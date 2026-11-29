// CONNECTIONS GRAPH — the generic, contract-themed drawing. It renders the
// nodes and edges it is GIVEN; it knows no application vocabulary. The kinds are
// an `edgeKinds` vocabulary mapped to status tones of the nearest `@md` theme.
// FA-specific overlays (places, actor/subject detail, verdict marks) are injected
// by a consumer through the `render*` slots — the core stays generic.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { useTheme } from "styled-components";
import {
	buildGraph,
	visibleIds,
	loopKindsOf,
	foldEdges,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import { textOf } from "@md-code/sections/default/data-display/ConnectionsGraph/model/layout/ribbon-words";
import type {
	EdgeKind,
	GraphEdge,
	GraphNode,
	Box,
	BoxPill,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import { Canvas, Overlay, OverlayHead, PlacesHost, ZoomBar, ZoomBtn, Pct } from "./styles";
import { Drawing } from "./Drawing";
import type { DrawingScene } from "./Drawing";
import { PAD } from "./Drawing";
import { HoverLine, KindLine, RibbonLine, StatusLine } from "./Overlays";
import { useZoomPan, ZOOM_MIN, ZOOM_MAX, ZOOM_STEP } from "./useZoomPan";
import { chromeOf, edgeColorsOf, nodeColorsOf } from "./theme";

/**
 * The generic connections-graph section.
 *
 * A consumer adds a new language/project/rule/dataset by passing more
 * `nodes`/`edges`/`edgeKinds` — there is no core edit. `edgeKinds` maps each
 * kind key to a STATUS TONE, which the drawing resolves against the nearest
 * theme's `colors.status` map (`theme.colors.status[tone].content`). The section
 * reads the NEAREST `@md` theme (it forces no zone); nest your own
 * `ThemeProvider` around it.
 */
export interface ConnectionsGraphProps {
	/** The boxes. */
	nodes: GraphNode[];
	/** The arrows. */
	edges: GraphEdge[];
	/** The kind vocabulary: key → status tone (colours). Its ORDER is the order of
	 *  a box side's ribbons, so a ribbon sits where its filter chip sits. */
	edgeKinds: EdgeKind[];
	/** The focused node id (highlighted), or null. */
	focus?: string | null;
	/** Called when a node is clicked (toggle focus). */
	onFocus?: ((id: string | null) => void) | null;
	/** The inline canvas height in px. */
	height?: number;
	/** Show every node, not only those touched by an edge. */
	showAll?: boolean;
	/** Double the canvas height (grow with the page without a media query). */
	growOnWide?: boolean;
	/** Node ids to keep visible even without an edge. */
	keep?: string[];
	/** A kind the consumer points at (its own chip): every ribbon of it lights up,
	 *  every other kind steps back. */
	focusKind?: string | null;
	/** The box the highlighted kind is about: its ribbons of that kind are the
	 *  ones that light up and the ones the kind line reads. */
	focusBox?: string | null;
	/** The opening scale: `natural` = readable (100%, or the whole width if that is at least half size), `fit` = the whole drawing. */
	start?: "natural" | "fit";
	/** Injected inside a box group — a consumer's verdict glyph / extra marks (SVG). Receives the placed box too, so a glyph can anchor to a corner. */
	renderNodeExtra?: (node: GraphNode, box: Box) => ReactNode;
	/** Injected into the hover line — a consumer's richer edge detail (HTML). */
	renderEdgeDetail?: (edge: GraphEdge) => ReactNode;
	/** Injected when a box's overflow control is clicked — a consumer's panel. `close` dismisses it. */
	renderPlaces?: (node: GraphNode, close: () => void) => ReactNode;
}

/**
 * ConnectionsGraph — draws a generic nodes/edges graph, themed by the nearest
 * `@md` provider. Pass `nodes`, `edges` and the `edgeKinds` vocabulary (kind →
 * status tone); focus, zoom, hover and the toolbar are built in.
 */
export const ConnectionsGraph = (props: ConnectionsGraphProps): ReactElement => {
	const {
		nodes,
		edges,
		edgeKinds,
		focus = null,
		onFocus,
		height = 320,
		showAll = false,
		growOnWide = false,
		keep = [],
		start = "natural",
		focusKind = null,
		focusBox = null,
		renderNodeExtra,
		renderEdgeDetail,
		renderPlaces,
	} = props;
	const theme = useTheme();
	const chrome = useMemo(() => chromeOf(theme), [theme]);
	const edgeColors = useMemo(() => edgeColorsOf(theme, edgeKinds, chrome), [theme, edgeKinds, chrome]);
	const nodeColors = useMemo(() => nodeColorsOf(theme, chrome), [theme, chrome]);

	const [hover, setHover] = useState<GraphEdge | null>(null);
	const [hoverRibbon, setHoverRibbon] = useState<BoxPill | null>(null);

	const [placesFor, setPlacesFor] = useState<string | null>(null);
	const [full, setFull] = useState(false);

	// Self-relations are badges on the box, so the canvas keeps only arrows
	// between different nodes.
	const drawEdges = useMemo(() => edges.filter((e) => e.from !== e.to), [edges]);
	const loopKinds = useMemo(() => loopKindsOf(edges), [edges]);
	const visible = useMemo(
		() => visibleIds({ nodes, edges, focus, showAll, keep }),
		[nodes, edges, focus, showAll, keep],
	);
	// The tree grows out of ONE box: the neighbour the consumer kept (the entity
	// the reader selected), else the focused box.
	const centre = keep[0] ?? focusBox ?? focus;
	// The selected box carries the numbers: ONE row per relation kind INSIDE it —
	// `typeImport ×127 · ✕93` — instead of a stack of pills beside it. The rows
	// are the kind's hover zone and the box grows to hold them.
	const rowsOf = useMemo(() => {
		const map = new Map<string, { kind: string; text: string }[]>();
		if (!centre) return map;
		const order = edgeKinds.map((k) => k.key);
		const sums = new Map<string, { count: number; refused: number }>();
		for (const w of foldEdges(drawEdges)) {
			if (w.from !== centre && w.to !== centre) continue;
			const at = sums.get(w.kind) ?? { count: 0, refused: 0 };
			// A pair the architecture only DECLARES was never observed: it adds no
			// instances, only its refusals — the row still exists.
			if (w.muted !== true) at.count += w.count ?? 1;
			at.refused += w.refused ?? (w.broken === true ? (w.count ?? 1) : 0);
			sums.set(w.kind, at);
		}
		const rows = [...sums.entries()]
			.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
			.map(([kind, n]) => ({ kind, text: textOf(kind, n.count, n.refused) }));
		if (rows.length) map.set(centre, rows);
		return map;
	}, [centre, drawEdges, edgeKinds]);
	const drawNodes = useMemo(() => {
		const shown = nodes.filter((n) => visible.has(n.id));
		const rows = centre ? rowsOf.get(centre) : undefined;
		if (!rows?.length) return shown;
		// The box's own text IS the counts: the listed type names are replaced, and
		// the box asks for every row instead of `+N more`.
		return shown.map((n) => (n.id === centre ? { ...n, lines: rows.map((r) => r.text), allLines: true } : n));
	}, [nodes, visible, centre, rowsOf]);
	const loopsOf = useCallback((id: string): number => loopKinds.get(id)?.length ?? 0, [loopKinds]);
	const {
		positions,
		width,
		height: graphH,
		links,
		trunks,
		pills,
	} = useMemo(
		() =>
			buildGraph(drawNodes, drawEdges, {
				loopsOf,
				kindOrder: edgeKinds.map((k) => k.key),
				centre,
			}),
		[drawNodes, drawEdges, loopsOf, edgeKinds, centre],
	);
	// A box's human name, for the ribbon line's target list.
	const labelOf = useMemo(() => {
		const names = new Map(drawNodes.map((n) => [n.id, n.label]));
		return (id: string): string => names.get(id) ?? id;
	}, [drawNodes]);
	// The pill a highlighted kind stands for at the box the consumer named (its own
	// chip is hovered): what the kind line reads out.
	const kindPill = useMemo(
		() => (focusKind && focusBox ? (pills.find((p) => p.box === focusBox && p.kind === focusKind) ?? null) : null),
		[pills, focusKind, focusBox],
	);
	// Pointing at ANY wire, trunk or row of a kind lights that whole kind: the
	// centre's pill of it is the one object the drawing and the caption share.
	const setHoverKind = useCallback(
		(kind: string | null): void => {
			setHoverRibbon(kind ? (pills.find((p) => p.kind === kind) ?? null) : null);
			setHover(null);
		},
		[pills],
	);
	const selfCount = useMemo(() => edges.filter((e) => e.from === e.to).length, [edges]);
	const placesNode = useMemo(
		() => (placesFor ? (drawNodes.find((n) => n.id === placesFor) ?? null) : null),
		[placesFor, drawNodes],
	);

	const fullW = width + PAD.x * 2;
	const fullH = Math.max(graphH, height) + PAD.y * 2;
	const zp = useZoomPan({ fullW, fullH, start, relayoutKey: `${drawNodes.length}:${width}:${graphH}:${full}` });

	// Esc leaves the preview: the one key a full-window layer must answer.
	useEffect(() => {
		if (!full) return undefined;
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") setFull(false);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [full]);

	const vertices = {
		colorOf: edgeColors.colorOf,
		broken: edgeColors.broken,
		colors: edgeColors.colors,
		via: chrome.via,
		panel: chrome.panel,
	};
	const scene: DrawingScene = {
		drawNodes,
		loopKinds,
		zp,
		full,
		hover,
		hoverRibbon,
		focusKind,
		focus,
		onFocus,
		height,
		growOnWide,
		positions,
		links,
		trunks,
		rows: rowsOf,
		pills,
		colors: nodeColors,
		fontFamily: theme.font.family.text,
		vertices,
		setHover,
		setHoverRibbon,
		setHoverKind,
		setPlacesFor,
		renderNodeExtra,
	};
	const toolbar = (
		<ZoomBar $bg={chrome.panel} $edge={chrome.edge}>
			<ZoomBtn
				type="button"
				title="Zoom out"
				onClick={() => zp.zoomCentre(1 / ZOOM_STEP)}
				disabled={zp.zoom.s <= ZOOM_MIN}
			>
				−
			</ZoomBtn>
			<Pct
				type="button"
				title="Fit the whole graph"
				onClick={() => zp.setZoom(zp.centred(1))}
				disabled={zp.zoom.s === 1}
			>
				{Math.round(zp.scale * 100)}%
			</Pct>
			<ZoomBtn type="button" title="Zoom in" onClick={() => zp.zoomCentre(ZOOM_STEP)} disabled={zp.zoom.s >= ZOOM_MAX}>
				+
			</ZoomBtn>
			<ZoomBtn
				type="button"
				title={full ? "Leave the fullscreen preview (Esc)" : "Open the graph fullscreen"}
				onClick={() => setFull(!full)}
			>
				{full ? "✕" : "⛶"}
			</ZoomBtn>
		</ZoomBar>
	);
	const placesPanel =
		renderPlaces && placesNode ? (
			<PlacesHost $bg={chrome.panel} $edge={chrome.edge}>
				{renderPlaces(placesNode, () => setPlacesFor(null))}
			</PlacesHost>
		) : null;

	return (
		<div style={{ display: "grid", gap: 10 }}>
			{full ? (
				<Overlay $bg={chrome.canvas} $z={theme.zIndex.alert}>
					<OverlayHead>
						<span>
							{drawNodes.length} nodes · {drawEdges.length} edges
						</span>
						<span>wheel = zoom · drag = move · Esc = close</span>
						<div style={{ marginLeft: "auto" }}>{toolbar}</div>
					</OverlayHead>
					<Canvas $panning={zp.panning} $bg={chrome.canvas} $edge={chrome.edge} style={{ flex: 1, minHeight: 0 }}>
						<Drawing scene={scene} />
						{placesPanel}
					</Canvas>
				</Overlay>
			) : (
				<div style={{ position: "relative", minWidth: 0 }}>
					{toolbar}
					<Canvas $panning={zp.panning} $bg={chrome.canvas} $edge={chrome.edge}>
						<Drawing scene={scene} />
						{placesPanel}
					</Canvas>
				</div>
			)}
			{hoverRibbon ? (
				<RibbonLine
					pill={hoverRibbon}
					labelOf={labelOf}
					colorOf={edgeColors.colorOf}
					brokenColor={edgeColors.broken}
					chrome={chrome}
				/>
			) : kindPill ? (
				<KindLine
					pill={kindPill}
					labelOf={labelOf}
					colorOf={edgeColors.colorOf}
					brokenColor={edgeColors.broken}
					chrome={chrome}
				/>
			) : hover ? (
				<HoverLine edge={hover} colorOf={edgeColors.colorOf} chrome={chrome} renderDetail={renderEdgeDetail} />
			) : (
				<StatusLine nodeCount={drawNodes.length} edgeCount={drawEdges.length} selfCount={selfCount} chrome={chrome} />
			)}
		</div>
	);
};

export default ConnectionsGraph;
