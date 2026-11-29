// The canvas's small read-outs: the ribbon line (the pill under the pointer: its
// count and the boxes it reaches), the hover line (the hovered arrow's kind
// and endpoints) and the status line (the counts). The zoom toolbar is rendered
// inline by the section (it needs the zoom controls and fullscreen toggle). The
// FA-specific places panel and actor/subject detail are NOT here — a consumer
// injects them through `renderPlaces` / `renderEdgeDetail`.

import type { ReactElement, ReactNode } from "react";
import { Line } from "./styles";
import {
	brokenOfPill,
	countOfPill,
	seatsOfPill,
	targetsOf,
	textOfPill,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type {
	BoxPill,
	GraphEdge,
} from "@md-code/sections/default/data-display/ConnectionsGraph/model/index";
import type { GraphChrome } from "./theme";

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

// How a ribbon line paints itself: the reader's own names for boxes and kinds.
type RibbonPaint = {
	labelOf: (id: string) => string;
	colorOf: (kind: string) => string;
	brokenColor: string;
	chrome: GraphChrome;
};

// One pill's facts, as text: the count line and the boxes it reaches. Shared by
// the ribbon line (a hovered pill) and the kind line (a hovered filter chip).
const PillFacts = ({ pill, ...paint }: { pill: BoxPill } & RibbonPaint): ReactElement => {
	const count = countOfPill(pill);
	const refused = brokenOfPill(pill) > 0 && brokenOfPill(pill) >= count;
	return (
		<>
			<span style={{ color: refused ? paint.brokenColor : paint.colorOf(pill.kind) }}>{textOfPill(pill)}</span>
			<span style={{ color: paint.chrome.dim }}>: {targetsOf(seatsOfPill(pill), paint.labelOf).join(", ")}</span>
		</>
	);
};

// The pill under the pointer: which box, how many instances of which kind it
// has both ways — and WHERE they go, one `box ×count` per target. The reader
// follows a kind to five places by pointing at ONE pill instead of reading five.
const RibbonLine = ({ pill, ...paint }: { pill: BoxPill } & RibbonPaint): ReactElement => (
	<Line data-ribbon-line>
		<span style={{ color: paint.chrome.dim }}>{paint.labelOf(pill.box)} · </span>
		<PillFacts pill={pill} {...paint} />
	</Line>
);

// The kind line: the consumer points at its own filter chip (`focusKind`), the
// section answers with that kind's one pill at the box the chip is about — the
// same line a hovered pill gives, so both paths read alike.
const KindLine = ({ pill, ...paint }: { pill: BoxPill } & RibbonPaint): ReactElement => (
	<Line data-kind-line>
		<span style={{ color: paint.chrome.dim }}>{paint.labelOf(pill.box)} · </span>
		<PillFacts pill={pill} {...paint} />
	</Line>
);

// The status line when nothing is hovered: the counts and the self rule note.
const StatusLine = ({ nodeCount, edgeCount, selfCount, chrome }: StatusLineProps): ReactElement => (
	<Line data-status style={{ color: chrome.dim }}>
		{nodeCount} nodes · {edgeCount} edges
		{selfCount ? ` · ${selfCount} self-relation${selfCount === 1 ? "" : "s"} (↻ on the box)` : ""} — click a box for its
		boundary
	</Line>
);

export { KindLine, HoverLine, RibbonLine, StatusLine };
