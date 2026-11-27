// The entity screen: pick a code entity on the left, see ITS boundary on the right.
// The canvas is the ENTITY graph — one box per entity, with the paths it may be
// met at listed inside — so "what may be done with this entity, and by whom" is
// read as the rule itself, not a projection onto folders. The panes live in
// `graph-screen/`; this screen is the state and the navigation.

import React, { useMemo, useState } from "react";
import { Badge, Title } from "@md-code/follow-architecture/report/user-report/src/components/ui.js";
import { EntityDetail } from "@md-code/follow-architecture/report/user-report/src/components/EntityDetail.js";
import { kindColors } from "@md-code/follow-architecture/report/user-report/src/theme.js";
import { nodeLabel, plural } from "@md-code/follow-architecture/report/user-report/src/utils/format.js";
import {
	edgeKinds,
	edgeKindCounts,
	edgesOfKind,
} from "@md-code/follow-architecture/report/user-report/src/utils/edges.js";
import { navigate } from "@md-code/follow-architecture/report/user-report/src/utils/router.js";
import { Layout, Cell, Dash, DashHead } from "./graph-screen/styles";
import { EntityListPane, HomesPane, GraphPane } from "./graph-screen/panes";
import type { ScreenProps } from "./contract";
import type { EntitySummary } from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { AccessEdge } from "@md-code/follow-architecture/entities/overview/graph.js";

// The selection the URL names: the entity (or the first), the kind filter, the focus.
const selectionOf = (
	params: ScreenProps["params"],
	entities: readonly EntitySummary[],
): { entitySlug: string | null; entity: EntitySummary | null; kind: string; focus: string | null } => {
	const entitySlug = params.entity ?? entities[0]?.slug ?? null;
	return {
		entitySlug,
		entity: entities.find((r) => r.slug === entitySlug) ?? null,
		kind: params.kind ?? "all",
		focus: params.focus ?? null,
	};
};

// The graph route params: only the non-default values travel in the hash.
const graphParams = (ask: {
	entitySlug: string | null;
	kind: string;
	focus: string | null;
}): Record<string, string> => {
	const params: Record<string, string> = {};
	if (ask.entitySlug) params.entity = ask.entitySlug;
	if (ask.kind !== "all") params.kind = ask.kind;
	if (ask.focus) params.focus = ask.focus;
	return params;
};

// An entity's boundary is BOTH sides: who may reach its code (`e.to`) and where
// its own code may go (`e.from`). Dropping one side lost real declarations.
const entityEdgesOf = (all: readonly AccessEdge[], entity: EntitySummary | null): AccessEdge[] => {
	if (!entity) return [...all];
	return all.filter((e) => e.to === entity.slug || e.from === entity.slug);
};

// The boxes involved in the entity's picture (the entity plus its arrow ends), or
// every entity box when "show all" is on.
const entityNodesOf = (
	all: readonly { slug: string }[],
	entity: EntitySummary | null,
	edges: readonly AccessEdge[],
	showAll: boolean,
): { slug: string }[] => {
	if (!entity || showAll) return [...all];
	const involved = new Set([entity.slug, ...edges.flatMap((e) => [e.from, e.to])]);
	return all.filter((n) => involved.has(n.slug));
};

export const GraphScreen = ({ data, params }: ScreenProps): React.JSX.Element => {
	const { nodes, access, entities } = data;
	const [query, setQuery] = useState("");
	const [showAll, setShowAll] = useState(false);

	const { entitySlug, entity, kind, focus } = selectionOf(params, entities);

	const colors = useMemo(() => kindColors(access.kinds), [access.kinds]);
	const entityEdges = useMemo(() => entityEdgesOf(access.entityEdges ?? [], entity), [access.entityEdges, entity]);
	const entityGraphNodes = useMemo(
		() => entityNodesOf(access.entityNodes ?? [], entity, entityEdges, showAll),
		[access.entityNodes, entity, entityEdges, showAll],
	);
	const edges = useMemo(() => edgesOfKind(entityEdges, kind), [entityEdges, kind]);
	const kinds = useMemo(() => edgeKinds(entityEdges), [entityEdges]);
	const counts = useMemo(() => edgeKindCounts(entityEdges), [entityEdges]);

	const setEntity = (slug: string): void => navigate("graph", { entity: slug });
	const setKind = (k: string): void => navigate("graph", graphParams({ entitySlug, kind: k, focus }));
	const setFocus = (slug: string | null): void => navigate("graph", graphParams({ entitySlug, kind, focus: slug }));

	return (
		<>
			<Layout>
				<Cell>
					<EntityListPane entities={entities} entity={entity} query={query} onQuery={setQuery} onEntity={setEntity} />
					{entity?.homes?.length ? <HomesPane entity={entity} /> : null}
				</Cell>
				<Cell>
					<GraphPane
						entityEdges={entityEdges}
						edges={edges}
						entityGraphNodes={entityGraphNodes}
						kinds={kinds}
						kind={kind}
						counts={counts}
						colors={colors}
						focus={focus}
						showAll={showAll}
						onKind={setKind}
						onFocus={setFocus}
						onShowAll={() => setShowAll((v) => !v)}
					/>
				</Cell>
			</Layout>

			{entity ? <EntityDash entity={entity} nodes={nodes} graph={access} /> : null}
		</>
	);
};

// A DASHBOARD, not a rail: the entity's own answers sit under the two main panes
// and flow across the full width.
const EntityDash = ({
	entity,
	nodes,
	graph,
}: {
	entity: EntitySummary;
	nodes: ScreenProps["data"]["nodes"];
	graph: ScreenProps["data"]["access"];
}): React.JSX.Element => (
	<Dash>
		<DashHead>
			<Title>{entity.name}</Title>
			<Badge color="#b48ef0">{entity.slug}</Badge>
			{entity.homes?.length ? <Badge color="#f0a35e">{nodeLabel(entity.homes[0], 2)}</Badge> : null}
			{entity.exampleCount ? <Badge color="#8b9bb4">{plural(entity.exampleCount, "match", "matches")}</Badge> : null}
		</DashHead>
		<EntityDetail entity={entity} nodes={nodes} graph={graph} />
	</Dash>
);
