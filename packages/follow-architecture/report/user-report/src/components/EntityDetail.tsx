// The entity's answers as a dashboard of cards: how it is detected, a real
// example, what its code may do, what may be done with it, and the report it
// prints when misfiled. The cards live in `entity-detail/`; this component is the
// example/template wiring and the card order only.

import React from "react";
import { Dashboard } from "./entity-detail/styles";
import {
	outgoingOf,
	fillOf,
	InferCard,
	ExampleCard,
	OutgoingCard,
	ActionsCard,
	ReportCard,
} from "./entity-detail/cards";
import type { EntitySummary, NodeSummary } from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { AccessGraph } from "@md-code/follow-architecture/entities/overview/graph.js";

type EntityDetailProps = {
	entity: EntitySummary;
	nodes?: NodeSummary[];
	graph?: AccessGraph | null;
	showInfer?: boolean;
};

// A report template read literally looks like a broken message. Filled with
// the example this entity actually has, it is the sentence the rule prints.
const folderOf = (file: string | undefined): string => (file ? file.split("/").slice(0, -1).join("/") : "");

// The example's own fields, when it has them (the name and the file).
const exampleValues = (example: EntitySummary["examples"][number] | undefined): Record<string, string> => {
	const values: Record<string, string> = { folder: folderOf(example?.file) };
	if (example?.name) values.what = example.name;
	if (example?.file) values.path = example.file;
	return values;
};

// The home's own fields, when the tree names one (the path and the slug).
const homeValues = (home: EntitySummary["homes"][number] | undefined): Record<string, string> => {
	const values: Record<string, string> = {};
	if (home?.paths?.[0]) values.destination = home.paths[0];
	if (home?.slug) values.destinationSlug = home.slug;
	return values;
};

const templateValues = (entity: EntitySummary): Record<string, string> => ({
	what: entity.name ?? "",
	path: "",
	destination: "…",
	destinationSlug: "…",
	...exampleValues(entity.examples?.[0]),
	...homeValues(entity.homes?.[0]),
});

// The "no matches" note when the infer classifies nothing in this repository.
const NoMatches = (): React.JSX.Element => (
	<div style={{ fontSize: 12.5, color: "#fbbf24" }}>
		No code in this repository matches this entity — the declared `infer` block classifies nothing here.
	</div>
);

export const EntityDetail = ({ entity, graph = null, showInfer = true }: EntityDetailProps): React.JSX.Element => {
	const example = entity.examples?.[0] ?? null;
	const outgoing = outgoingOf(entity, graph);
	const fill = fillOf(templateValues(entity));

	return (
		<Dashboard>
			{showInfer ? <InferCard entity={entity} /> : null}
			{entity.exampleCount === 0 ? <NoMatches /> : null}
			<ExampleCard example={example} />
			<EntityCards entity={entity} outgoing={outgoing} fill={fill} />
		</Dashboard>
	);
};

// The cards that depend on what the entity declares: its reach, its actions, its
// report. Each appears only when the entity has the thing it answers.
const EntityCards = ({
	entity,
	outgoing,
	fill,
}: {
	entity: EntitySummary;
	outgoing: ReturnType<typeof outgoingOf>;
	fill: (text: string | null | undefined) => string;
}): React.JSX.Element => (
	<>
		{outgoing.length ? <OutgoingCard entity={entity} outgoing={outgoing} /> : null}
		{entity.actions?.length ? <ActionsCard entity={entity} /> : null}
		{entity.report?.message ? <ReportCard entity={entity} fill={fill} /> : null}
	</>
);
