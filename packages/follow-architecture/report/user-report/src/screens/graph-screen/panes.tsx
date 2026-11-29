"use strict";

// The entity screen's panes: the list with its homes, the graph view, the head.

import React from "react";
import {
	Badge,
	Empty,
	Panel,
	PanelHead,
	SearchBox,
	Subtle,
	Title,
} from "@md-code/follow-architecture/report/user-report/src/components/ui";
import { GraphView } from "@md-code/follow-architecture/report/user-report/src/components/GraphView";
import { nodeLabel, plural, matchesText } from "@md-code/follow-architecture/report/user-report/src/utils/format";
import { EntityRow, Scroll, Bar, KindButton } from "./styles";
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

// The kind filter buttons: "all" plus one per action the entity declares.
const KindBar = ({
	kinds,
	kind,
	counts,
	total,
	colors,
	onKind,
}: {
	kinds: readonly string[];
	kind: string;
	counts: Map<string, number>;
	total: number;
	colors: Record<string, string>;
	onKind: (k: string) => void;
}): React.JSX.Element => (
	<Bar style={kinds.length ? undefined : { display: "none" }}>
		<KindButton $active={kind === "all"} $color="#d7dee8" onClick={() => onKind("all")}>
			all {total}
		</KindButton>
		{kinds.map((k) => (
			<KindButton key={k} $active={kind === k} $color={colors[k]} onClick={() => onKind(k)}>
				{k} {counts.get(k) ?? 0}
			</KindButton>
		))}
	</Bar>
);

// The boxes the canvas draws: the arrows' ends plus the selected entity, whose box
// is drawn even when no relation touches it.
const drawnEntities = (entitySlug: string | null, edges: readonly AccessEdge[]): number =>
	new Set([...(entitySlug ? [entitySlug] : []), ...edges.flatMap((e) => [e.from, e.to])]).size;

// Never a bare "0 · 0" over an empty rectangle: with nothing to draw, say why.
const nothingText = (name: string, relations: number, kind: string): string =>
	relations
		? `No ${kind} relation touches ${name} in this scan — clear the filter to see all ${relations}.`
		: `No relation touches ${name} in this scan: nothing it declares is read, called or imported by another entity, and the architecture declares no rule for it either.`;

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

const GraphPane = (ask: GraphPaneAsk): React.JSX.Element => {
	const {
		entitySlug,
		entityName,
		entityEdges,
		edges,
		entityGraphNodes,
		columns,
		kinds,
		kind,
		counts,
		colors,
		focus,
		showAll,
		onKind,
		onFocus,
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
			<KindBar kinds={kinds} kind={kind} counts={counts} total={entityEdges.length} colors={colors} onKind={onKind} />
			<GraphView
				scene={{
					nodes: entityGraphNodes,
					edges,
					kindColors: colors,
					focus,
					onFocus,
					showAll,
					height: 420,
					growOnWide: true,
					compact: true,
					columns,
					keep: entitySlug ? [entitySlug] : [],
				}}
			/>
			{edges.length === 0 ? (
				<Empty>{nothingText(entityName ?? "this entity", entityEdges.length, kind)}</Empty>
			) : null}
			<Subtle style={{ display: "block", marginTop: 8 }}>
				{
					"an arrow points from the code that does the thing to the code it does it to: “left ──import──▶ right” = left imports right. The number is how many places the scan saw doing it (a red arrow counts the refusals); a faint dashed arrow is declared by the config but never seen in this scan — hover for the exact sentence and its file:line"
				}
			</Subtle>
		</Panel>
	);
};
export { EntityListPane, HomesPane, GraphPane };
export type { GraphPaneAsk };
