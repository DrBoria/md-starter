"use strict";

// The entity screen's panes: the entity list (with the "may live in" homes), the
// graph view (kind filters, the canvas, the no-edge notes), and the dashboard
// head. Split from the screen so each pane is one named block.

import React from "react";
import { Badge, Panel, PanelHead, SearchBox, Subtle, Title } from "../../components/ui";
import { AccessGraph } from "../../components/AccessGraph";
import { nodeLabel, plural, matchesText } from "../../utils/format";
import { EntityRow, Scroll, Bar, KindButton } from "./styles";
import type { EntitySummary } from "../../../../../entities/overview/summaries";
import type { EntityNode, Mention, AccessEdge } from "../../../../../entities/overview/graph";

// The entity list: search, and one row per entity with its example count.
const EntityListPane = ({ entities, entity, query, onQuery, onEntity }: { entities: readonly EntitySummary[]; entity: EntitySummary | null; query: string; onQuery: (q: string) => void; onEntity: (slug: string) => void }): React.JSX.Element => {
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
							<span style={{ marginLeft: "auto", fontSize: 11, color: "#6b7788" }}>{plural(r.exampleCount, "match", "matches")}</span>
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
				<div key={h.slug} style={{ fontSize: 12.5, fontFamily: "monospace", overflowWrap: "anywhere", marginBottom: 4 }}>
					<span style={{ color: "#6ea8fe" }}>{label || path}</span> {path && path !== label ? <span style={{ color: "#6b7788" }}>{path}</span> : null}
				</div>
			);
		})}
	</Panel>
);

// The note when an entity has no edges: no action names it, or it has no `where`.
// The rules that name it as an actor are listed so its screen is not empty.
const NoEdgesNote = ({ entity, mentions, colors }: { entity: EntitySummary; mentions: readonly Mention[]; colors: Record<string, string> }): React.JSX.Element => (
	<div style={{ marginBottom: 12, fontSize: 13, color: "#c3ccd9" }}>
		{entity.homes?.length ? (
			<>No action names this entity as a source or a target — nothing may reach it and it reaches nothing.</>
		) : (
			<>
				<span style={{ color: "#fbbf24" }}>
					This entity has no <code>where</code>: it may live in any folder, so it has no single box to draw.
				</span>{" "}
				Add <code>{"where: [{ node: … }]"}</code> to pin it down.
			</>
		)}
		{mentions.length ? (
			<div style={{ marginTop: 10 }}>
				<div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.7, color: "#6b7788", marginBottom: 4 }}>
					rules that name this entity as the actor
				</div>
				{mentions.map((m, i) => (
					<div key={i} style={{ fontFamily: "monospace", fontSize: 12, color: "#c3ccd9" }}>
						<code>{m.targetEntity}</code> <span style={{ color: colors[m.kind] ?? "#7d8899" }}>{m.kind}</span> — {m.targetPaths.join(" | ")}
					</div>
				))}
			</div>
		) : null}
	</div>
);

// The kind filter buttons: "all" plus one per action the entity declares.
const KindBar = ({ kinds, kind, counts, total, colors, onKind }: { kinds: readonly string[]; kind: string; counts: Map<string, number>; total: number; colors: Record<string, string>; onKind: (k: string) => void }): React.JSX.Element => (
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

// The graph pane: the counts, the show-all toggle, the filters, the canvas, and
// the direction note. `unplaceable` counts the rules that name no folder.
type GraphPaneAsk = {
	entity: EntitySummary | null;
	entityEdges: readonly AccessEdge[];
	edges: AccessEdge[];
	entityGraphNodes: EntityNode[];
	kinds: string[];
	kind: string;
	counts: Map<string, number>;
	colors: Record<string, string>;
	focus: string | null;
	showAll: boolean;
	mentions: Mention[];
	unplaceableCount: number;
	onKind: (k: string) => void;
	onFocus: (slug: string | null) => void;
	onShowAll: () => void;
};

const GraphPane = (ask: GraphPaneAsk): React.JSX.Element => {
	const { entity, entityEdges, edges, entityGraphNodes, kinds, kind, counts, colors, focus, showAll, mentions, unplaceableCount, onKind, onFocus, onShowAll } = ask;
	return (
		<Panel style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
			<PanelHead>
				<Title>Graph View</Title>
				<Badge color="#8b9bb4">
					{plural(new Set(edges.flatMap((e) => [e.from, e.to])).size, "entity", "entities")} · {plural(edges.length, "rule")}
				</Badge>
				<KindButton $active={showAll} $color="#6b7788" onClick={onShowAll} style={{ marginLeft: "auto" }}>
					{showAll ? "Only connected" : "Show all entities"}
				</KindButton>
			</PanelHead>
			{entity && !entityEdges.length ? <NoEdgesNote entity={entity} mentions={mentions} colors={colors} /> : null}
			<KindBar kinds={kinds} kind={kind} counts={counts} total={entityEdges.length} colors={colors} onKind={onKind} />
			<AccessGraph nodes={entityGraphNodes} edges={edges} kindColors={colors} focus={focus} onFocus={onFocus} showAll={showAll} height={280} growOnWide />
			<Subtle style={{ display: "block", marginTop: 8 }}>
				{"an arrow points from the code that is imported or used INTO the code that imports or uses it: “left ──import──▶ right” = right imports left — hover for the exact sentence"}
			</Subtle>
			{unplaceableCount ? (
				<Subtle style={{ display: "block", marginTop: 10 }}>
					{unplaceableCount} rule(s) cannot be drawn as a folder arrow — the rule names a glob or a filter, not a folder.
				</Subtle>
			) : null}
		</Panel>
	);
};

export { EntityListPane, HomesPane, GraphPane };
export type { GraphPaneAsk };
