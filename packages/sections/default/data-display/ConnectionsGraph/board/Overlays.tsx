// The canvas's small read-outs: the hover line (the hovered edge's kind and
// endpoints) and the status line (the counts). The zoom toolbar is rendered
// inline by the section (it needs the zoom controls and fullscreen toggle). The
// FA-specific places panel and actor/subject detail are NOT here — a consumer
// injects them through `renderPlaces` / `renderEdgeDetail`.

import type { ReactElement, ReactNode } from "react";
import { Line } from "./styles.js";
import type { GraphEdge } from "@md-code/sections/default/data-display/ConnectionsGraph/model/index.js";
import type { GraphChrome } from "./theme.js";

type HoverLineProps = {
	edge: GraphEdge;
	colorOf: (kind: string) => string;
	chrome: GraphChrome;
	renderDetail?: (edge: GraphEdge) => ReactNode;
};

// The hovered edge's statement: its kind(s), then from → to, and a same-instance
// note. A consumer's richer detail is injected via `renderDetail`; the endpoints
// show their `fromLabel`/`toLabel` when the consumer names them.
const HoverLine = ({ edge, colorOf, chrome, renderDetail }: HoverLineProps): ReactElement => (
	<Line data-hover>
		{renderDetail ? renderDetail(edge) : null}
		<span style={{ color: colorOf(edge.kind) }}>{(edge.kinds ?? [edge.kind]).join(" · ")}</span>
		<span style={{ color: chrome.dim }}> · </span>
		{edge.fromLabel ?? edge.from}
		<span style={{ color: chrome.dim }}> ──▶ </span>
		{edge.toLabel ?? edge.to}
		{edge.same ? <span style={{ color: chrome.same }}> · same instance</span> : null}
	</Line>
);

type StatusLineProps = { nodeCount: number; edgeCount: number; selfCount: number; chrome: GraphChrome };

// The status line when nothing is hovered: the counts and the self rule note.
const StatusLine = ({ nodeCount, edgeCount, selfCount, chrome }: StatusLineProps): ReactElement => (
	<Line data-status style={{ color: chrome.dim }}>
		{nodeCount} nodes · {edgeCount} edges
		{selfCount ? ` · ${selfCount} self-relation${selfCount === 1 ? "" : "s"} (↻ on the box)` : ""} — click a box for its
		boundary
	</Line>
);

export { HoverLine, StatusLine };
