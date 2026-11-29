"use strict";

// The entity screen's panes: the list with its homes, the graph view, the head.

import React from "react";
import {
	Badge,
	Panel,
	PanelHead,
	SearchBox,
	Title,
} from "@md-code/follow-architecture/report/user-report/src/components/ui";
import { GraphView, type GraphScene } from "@md-code/follow-architecture/report/user-report/src/components/GraphView";
import { nodeLabel, plural, matchesText } from "@md-code/follow-architecture/report/user-report/src/utils/format";
import { EntityRow, Scroll, KindButton } from "./styles";
import { KindBar } from "./kind-bar";
import { GraphFoot } from "./graph-foot";
import type { EntitySummary } from "@md-code/follow-architecture/entities/overview/summaries";
import type { EntityNode, AccessEdge } from "@md-code/follow-architecture/entities/overview/graph";

// The entity list: search, and one row per entity with its example count.
const EntityListPane = ({
	entities,
	entity,
	query,
	onQuery,
	onEntity,
}: {
	entities: readonly EntitySummary[];
	entity: EntitySummary | null;
	query: string;
	onQuery: (q: string) => void;
	onEntity: (slug: string) => void;
}): React.JSX.Element => {
	const listed = entities.filter((r) => matchesText(`${r.slug} ${r.name}`, query));
	return (
		<Panel>
			<PanelHead>
				<Title>Entities</Title>
			</PanelHead>
			<SearchBox value={query} onChange={onQuery} placeholder="Filter entities…" />
			<Scroll style={{ marginTop: 8 }}>
				{listed.map((r) => (
					<EntityRow key={r.slug} $active={entity?.slug === r.slug} onClick={() => onEntity(r.slug)}>
						<div style={{ display: "flex", alignItems: "center", gap: 7 }}>
							<span style={{ fontSize: 13, fontWeight: 600 }}>{r.name}</span>
							<Badge color="#b48ef0">{r.slug}</Badge>
							<span style={{ marginLeft: "auto", fontSize: 11, color: "#6b7788" }}>
								{plural(r.exampleCount, "match", "matches")}
							</span>
						</div>
					</EntityRow>
				))}
			</Scroll>
		</Panel>
	);
};

// Where the selected entity may be declared: one line per home, the path shown
// only when it differs from the label (a folder whose name IS its path would
// print the same string twice).
const HomesPane = ({ entity }: { entity: EntitySummary }): React.JSX.Element => (
	<Panel>
		<PanelHead>
			<Title>May Live In</Title>
		</PanelHead>
		{entity.homes.map((h) => {
			const label = nodeLabel(h, 2);
			const path = h.paths?.join(" | ") ?? "";
			return (
				<div
					key={h.slug}
					style={{ fontSize: 12.5, fontFamily: "monospace", overflowWrap: "anywhere", marginBottom: 4 }}
				>
					<span style={{ color: "#6ea8fe" }}>{label || path}</span>{" "}
					{path && path !== label ? <span style={{ color: "#6b7788" }}>{path}</span> : null}
				</div>
			);
		})}
	</Panel>
);

// The boxes the canvas draws: the arrows' ends plus the selected entity, whose box
// is drawn even when no relation touches it.
const drawnEntities = (entitySlug: string | null, edges: readonly AccessEdge[]): number =>
	new Set([...(entitySlug ? [entitySlug] : []), ...edges.flatMap((e) => [e.from, e.to])]).size;

// The graph pane: the counts, the show-all toggle, the filters and the canvas.
type GraphPaneAsk = {
	entitySlug: string | null;
	entityName: string | null;
	entityEdges: readonly AccessEdge[];
	edges: AccessEdge[];
	entityGraphNodes: EntityNode[];
	columns: Record<string, number>;
	kinds: string[];
	kind: string;
	counts: Map<string, number>;
	colors: Record<string, string>;
	focus: string | null;
	showAll: boolean;
	onKind: (k: string) => void;
	onFocus: (slug: string | null) => void;
	onShowAll: () => void;
};

// What the canvas draws: the pane's whole answer in the section's terms. The
// pointed-at kind and the selected entity ride along, so a chip hover can light
// the ribbons of ONE kind at ONE box.
const sceneOf = (ask: GraphPaneAsk, hoverKind: string | null): GraphScene => ({
	nodes: ask.entityGraphNodes,
	edges: ask.edges,
	kindColors: ask.colors,
	focus: ask.focus,
	onFocus: ask.onFocus,
	showAll: ask.showAll,
	height: 420,
	growOnWide: true,
	compact: true,
	columns: ask.columns,
	keep: ask.entitySlug ? [ask.entitySlug] : [],
	kindOrder: ask.kinds,
	chipKind: hoverKind,
	chipBox: ask.entitySlug,
});

const GraphPane = (ask: GraphPaneAsk): React.JSX.Element => {
	// The kind the pointer rests on in the filter bar: the graph lights its ribbons.
	const [hoverKind, setHoverKind] = React.useState<string | null>(null);
	const {
		entitySlug,
		entityName,
		entityEdges,
		edges,
		kinds,
		kind,
		counts,
		colors,
		showAll,
		onKind,
		onShowAll,
	} = ask;
	return (
		<Panel style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
			<PanelHead>
				<Title>Graph View</Title>
				<Badge color="#8b9bb4">
					{plural(drawnEntities(entitySlug, edges), "entity", "entities")} ·{" "}
					{plural(edges.length, "relation")}
				</Badge>
				<KindButton $active={showAll} $color="#6b7788" onClick={onShowAll} style={{ marginLeft: "auto" }}>
					{showAll ? "Only connected" : "Show all entities"}
				</KindButton>
			</PanelHead>
			<KindBar
				kinds={kinds}
				kind={kind}
				counts={counts}
				total={entityEdges.length}
				colors={colors}
				onKind={onKind}
				onHover={setHoverKind}
			/>
			<GraphView scene={sceneOf(ask, hoverKind)} />
			<GraphFoot name={entityName ?? "this entity"} relations={entityEdges.length} kind={kind} drawn={edges.length} />
		</Panel>
	);
};
export { EntityListPane, HomesPane, GraphPane };
export type { GraphPaneAsk };
