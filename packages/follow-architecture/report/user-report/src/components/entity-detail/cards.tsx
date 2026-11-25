"use strict";

// The entity dashboard's cards: detection (the infer YAML + condition badges),
// the real example, the outgoing reach, the incoming actions, and the report
// template filled from the example. Each is one named card.

import React from "react";
import { Badge, Subtle } from "../ui";
import { CodeView } from "@md-code/components/code-view";
import { highlight } from "../../highlight";
import { inferToYaml } from "../../generate/infer";
import { describeQuery } from "../../utils/describe";
import { groupBy } from "../../../../../utils/group";
import { Section, Label, Arrow, Link, ArrowGlyph, Targets, Chip, Quote, Fix } from "./styles";
import type { EntitySummary, EntityExample, EntityAction } from "../../../../../entities/overview/summaries";
import type { AccessGraph } from "../../../../../entities/overview/graph";

const codeOf = (example: EntityExample | null): string | null => (example?.code ? example.code.lines.join("\n") : null);

// What code of THIS entity may reach: the graph edges it acts on, one row per
// kind, the targets deduped. An entity that declares no actions of its own would
// otherwise look like it does nothing.
type Outgoing = { kind: string; targets: string[] };
const outgoingOf = (entity: EntitySummary, graph: AccessGraph | null): Outgoing[] => {
	const acted = (graph?.edges ?? []).filter((e) => (e.actorEntities ?? []).includes(entity.slug) && e.from !== e.to && e.toPath);
	return groupBy(acted, (e) => e.kind).map(([kind, edges]) => ({ kind, targets: [...new Set(edges.map((e) => e.toPath ?? ""))] }));
};

// The report template filled from the example printed right next to it — the
// sentence a reader would actually see, not a raw `{what}` placeholder.
type TemplateValues = Record<string, string>;
const fillOf = (values: TemplateValues) => (text: string | null | undefined): string =>
	String(text ?? "").replace(/\{([A-Za-z]+)\}/g, (whole, key: string) => (values[key] != null && values[key] !== "" ? values[key] : whole));

// The detection card: the infer as YAML, and its condition lines as badges.
const InferCard = ({ entity }: { entity: EntitySummary }): React.JSX.Element => {
	const conditions = entity.infer ? (Array.isArray(entity.infer) ? entity.infer : [entity.infer]).flatMap(describeQuery) : [];
	return (
		<Section $wide>
			<Label>detected by (ts-morph facts)</Label>
			<CodeView highlight={highlight} title="architecture.yaml" lang="yaml" code={inferToYaml(entity.infer)} max="190px" />
			<div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
				{conditions.map((c, i) => (
					<Badge key={i} color="#b48ef0">
						{c}
					</Badge>
				))}
			</div>
		</Section>
	);
};

// The real example card: the matched lines tinted, or the "no matches" note.
const ExampleCard = ({ example }: { example: EntityExample | null }): React.JSX.Element => {
	if (!example || !codeOf(example)) return <Subtle>no matches in this repository</Subtle>;
	return (
		<Section $wide>
			<Label>real example — matched lines tinted</Label>
			<CodeView highlight={highlight} tone="good" title={`${example.name} — ${example.file}:${example.line}`} code={codeOf(example)} max="230px" matched={example.matched ?? null} />
		</Section>
	);
};

// One outgoing-reach row: this entity ──kind──▶ its targets.
const OutgoingCard = ({ entity, outgoing }: { entity: EntitySummary; outgoing: readonly Outgoing[] }): React.JSX.Element => (
	<Section $wide>
		<Label>what this entity's code may do</Label>
		{outgoing.map((o) => (
			<Arrow key={o.kind}>
				<Chip $c="#f0a35e" title={entity.slug}>
					{entity.slug}
				</Chip>
				<Link>
					<ArrowGlyph style={{ color: "#6ea8fe" }}>──{o.kind}──▶</ArrowGlyph>
					<Targets>
						<Chip $c="#8b9bb4" title={o.targets.join(" · ")}>
							{o.targets.join(" · ")}
						</Chip>
					</Targets>
				</Link>
			</Arrow>
		))}
	</Section>
);

// One incoming-action row: who ──kind──▶ this entity (checked as …, via …).
const ActionRow = ({ entity, action }: { entity: EntitySummary; action: EntityAction }): React.JSX.Element => {
	const from = action.from.length ? action.from.join(" | ") : "nobody";
	const via = action.scopeAccess?.length ? `via ${action.scopeAccess.map((x) => x.segments.join(".")).join(" · ")}` : null;
	return (
		<Arrow>
			<Chip $c="#8b9bb4" title={from}>
				{from}
			</Chip>
			<Link>
				<ArrowGlyph style={{ color: "#6ea8fe" }}>──{action.kind}──▶</ArrowGlyph>
				<Targets>
					{action.of ? (
						<Chip $c="#8b9bb4" title={`checked as ${action.of}`}>
							checked as {action.of}
						</Chip>
					) : null}
					<Chip $c="#f0a35e" title={entity.slug}>
						{entity.slug}
					</Chip>
					{via ? (
						<Chip $c="#56c8a8" title={via}>
							{via}
						</Chip>
					) : null}
				</Targets>
			</Link>
		</Arrow>
	);
};

const ActionsCard = ({ entity }: { entity: EntitySummary }): React.JSX.Element => (
	<Section $wide>
		<Label>what may be done with this entity, and by whom</Label>
		{(entity.actions ?? []).map((a) => (
			<ActionRow key={a.kind} entity={entity} action={a} />
		))}
	</Section>
);

// The report card: the message template filled from the example, and its fix.
const ReportCard = ({ entity, fill }: { entity: EntitySummary; fill: (text: string | null | undefined) => string }): React.JSX.Element => (
	<Section $wide>
		<Label>reported when misfiled</Label>
		<Quote>{fill(entity.report?.message)}</Quote>
		{entity.report?.fix ? <Fix>→ {fill(entity.report.fix)}</Fix> : null}
	</Section>
);

export { codeOf, outgoingOf, fillOf, InferCard, ExampleCard, OutgoingCard, ActionsCard, ReportCard };
export type { Outgoing, TemplateValues };
