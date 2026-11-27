"use strict";

// THE report's graph view: the report's data handed to the shared
// `@md-code/sections/connections-graph`. The drawing, the layout, the zoom/pan
// toolbar, the fullscreen preview and the hover line all come from the section;
// this file owns only what is the report's own:
//
//   * the box text (an entity's name + its places, an action word, a file count);
//   * the verdict paint (a ✕/✓ mark tinting the box and drawing its glyph);
//   * the actor/subject sentence in the hover line;
//   * the "places of this entity" panel opened by a box's `+N more`.
//
// The kind COLOURS are the report's palette (`kindColors` from the config's
// action order), installed as the zone's `colors.status` map for the duration of
// the drawing, so the section resolves a kind→tone like any other status key.

import React, { useMemo } from "react";
import { ThemeProvider, useTheme } from "styled-components";
import { ConnectionsGraph } from "@md-code/sections/connections-graph";
import type { Box, BoxTone, EdgeKind, GraphEdge, GraphNode } from "@md-code/sections/connections-graph/model";
import { theme as reportTheme } from "@md-code/follow-architecture/report/user-report/src/theme.js";
import type { AccessEdge, EntityNode } from "@md-code/follow-architecture/entities/overview/graph.js";
import type { NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";
import type {
	Mark,
	ProblemEdge,
} from "@md-code/follow-architecture/report/user-report/src/graph/representation/contract.js";
import type { ViewNode } from "@md-code/follow-architecture/report/user-report/src/graph/decision.js";

// A box the report may draw: the declared tree's node, an entity box, or a box
// the finding picture invented. All three carry `slug`/`name`/`paths`; only some
// carry places, an action word or a note.
type BoxNode = EntityNode | NodeSummary | ViewNode;

// An arrow the report may draw: a declared access edge or a finding's own
// (narrower) picture arrow.
type ArrowEdge = AccessEdge | ProblemEdge;

// The glyph in front of a repair's word — the box never shows a "split" sign
// next to the word "declare".
const GLYPH: Record<string, string> = {
	delete: "✕",
	split: "⑂",
	rewrite: "✎",
	merge: "⊕",
	declare: "◇",
	create: "＋",
	move: "→",
};

// The verdict paints: wrong (red cross), right (green tick). The same table the
// old local box used, now handed to the section as a `tone`.
const VERDICT: Record<Mark, BoxTone> = {
	wrong: { fill: "rgba(255,92,92,0.14)", stroke: "#ff5c5c", borderWidth: 2.2, borderDash: "6 4" },
	right: { fill: "rgba(74,222,128,0.10)", stroke: "#4ade80", borderWidth: 2.2, borderDash: "6 4" },
};

// What the drawing reads: the report's scene and the screen's view state. ONE
// object, so the view is not a pipe of ten forwarded fields.
export type GraphScene = {
	nodes: readonly BoxNode[];
	edges: readonly ArrowEdge[];
	kindColors: Record<string, string>;
	focus?: string | null;
	onFocus?: ((slug: string | null) => void) | null;
	height?: number;
	showAll?: boolean;
	growOnWide?: boolean;
	marks?: Record<string, Mark>;
	keep?: string[];
};

// A field only some of the box shapes carry.
const placesOf = (node: BoxNode): readonly string[] => ("places" in node && node.places ? node.places : []);
const noteOf = (node: BoxNode): string | null => ("note" in node ? (node.note ?? null) : null);
const actionOf = (node: BoxNode): string | undefined => ("action" in node && node.action ? node.action : undefined);

// The title and the places listed under it (an entity is ONE thing with several
// homes; a folder's title IS its path, so no second line repeats it).
const titleOf = (node: BoxNode): string => {
	const places = placesOf(node);
	const note = noteOf(node);
	return places.length || note ? (node.name ?? node.slug) : (node.paths?.[0] ?? node.slug);
};

// One box of the report's graph, as the generic section's node.
const toGraphNode = (node: BoxNode, mark: Mark | null): GraphNode => {
	const label = titleOf(node);
	const places = [...placesOf(node)].filter((place) => place !== label);
	const action = actionOf(node);
	return {
		id: node.slug,
		label,
		lines: places,
		detail: noteOf(node) ?? undefined,
		badge: action ? `${GLYPH[action] ?? "•"} ${action}` : undefined,
		count: node.fileCount || undefined,
		dashed: !node.fileCount,
		parents: node.parents ? [...node.parents] : undefined,
		tone: mark ? VERDICT[mark] : undefined,
	};
};

// One arrow, as the generic section's edge. The paths become the hover line's
// endpoint labels; the scope is the "reach without an import" pill.
const toGraphEdge = (edge: ArrowEdge): GraphEdge => ({
	from: edge.from,
	to: edge.to,
	kind: edge.kind,
	kinds: edge.kinds ?? [edge.kind],
	via: edge.scope ?? [],
	broken: edge.broken,
	same: edge.same,
	fromLabel: edge.fromPath,
	toLabel: edge.toPath,
});

// The drawing under the report's own status map: one `content`-only pair per
// action kind, so the section resolves each arrow's colour by key.
const zoneOf = (kindColors: Record<string, string>): typeof reportTheme => {
	const status = Object.fromEntries(
		Object.entries(kindColors ?? {}).map(([kind, color]) => [kind, { background: color, content: color }]),
	);
	return { ...reportTheme, colors: { ...reportTheme.colors, status: { ...reportTheme.colors.status, ...status } } };
};

// What the section hands its slots: the placed node's display fields. Stated
// HERE because the section's own type entry is not resolvable through this
// package's `node` module resolution (its d.ts refers to internal subpaths), and
// an unresolved type would make every field read in the slots unsafe.
type DrawnNode = { id: string; label: string; lines?: readonly string[] };

// The full list of an entity's places, ON the canvas: `+N more` opens it here.
const PlacesList = ({ node, onClose }: { node: DrawnNode; onClose: () => void }): React.JSX.Element => {
	const theme = useTheme();
	return (
		<>
			<span style={{ color: theme.color.textFaint }}>
				{(node.lines ?? []).length + 1} places of {node.label}:
			</span>
			{[node.label, ...(node.lines ?? [])].map((place) => (
				<code key={place} style={{ color: theme.color.textDim }}>
					{place}
				</code>
			))}
			<button
				type="button"
				onClick={onClose}
				style={{
					marginLeft: "auto",
					background: "transparent",
					border: `1px solid ${theme.color.border}`,
					borderRadius: 6,
					color: theme.color.textDim,
					cursor: "pointer",
					padding: "1px 8px",
					font: "inherit",
				}}
			>
				close
			</button>
		</>
	);
};

// The hovered arrow's sentence: who may do what to whom and how it is reached
// without an import. The section prints the kinds and the endpoints after this.
const sentenceOf = (edge: GraphEdge): React.JSX.Element => (
	<span style={{ color: "#c3ccd9", marginRight: 8 }}>
		{edge.fromLabel} <span style={{ color: "#6b7788" }}>may {edge.kind}</span> {edge.toLabel}
		{edge.via?.length ? (
			<span style={{ color: "#56c8a8" }}> · without an import, via {edge.via.join(" · ")}</span>
		) : null}
	</span>
);

// The drawing itself: the report's scene mapped onto the section's vocabulary.
const GraphView = React.memo(function GraphView({ scene }: { scene: GraphScene }): React.JSX.Element {
	const {
		nodes,
		edges,
		kindColors,
		focus = null,
		onFocus = null,
		height = 320,
		showAll = false,
		growOnWide = false,
		marks = {},
		keep = [],
	} = scene;
	const zone = useMemo(() => zoneOf(kindColors), [kindColors]);
	const graphNodes = useMemo(() => nodes.map((node) => toGraphNode(node, marks[node.slug] ?? null)), [nodes, marks]);
	const graphEdges = useMemo(() => edges.map(toGraphEdge), [edges]);
	const edgeKinds = useMemo<EdgeKind[]>(
		() => Object.keys(kindColors ?? {}).map((key) => ({ key, tone: key })),
		[kindColors],
	);

	return (
		<ThemeProvider theme={zone}>
			<ConnectionsGraph
				nodes={graphNodes}
				edges={graphEdges}
				edgeKinds={edgeKinds}
				focus={focus}
				onFocus={onFocus}
				height={height}
				showAll={showAll}
				growOnWide={growOnWide}
				keep={keep}
				renderNodeExtra={(node: DrawnNode, box: Box) =>
					marks[node.id] ? (
						<text
							x={box.x + box.w - 10}
							y={box.y + box.h - 7}
							fill={VERDICT[marks[node.id]].stroke}
							fontSize="12"
							fontWeight="700"
							textAnchor="end"
							fontFamily="monospace"
						>
							{marks[node.id] === "wrong" ? "✕" : "✓"}
						</text>
					) : null
				}
				renderPlaces={(node: DrawnNode, close: () => void) => <PlacesList node={node} onClose={close} />}
				renderEdgeDetail={sentenceOf}
			/>
		</ThemeProvider>
	);
});

export { GraphView };
