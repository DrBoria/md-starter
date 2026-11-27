"use strict";

// The entity dashboard's cards: detection (the ts-morph facts as a grid, with the
// infer YAML under it), the real example, the outgoing reach, the incoming
// actions, and the report template filled from the example. Each is one card.

import React from "react";
import {
	Mono,
	StatCell,
	StatGrid,
	StatValue,
	Subtle,
} from "@md-code/follow-architecture/report/user-report/src/components/ui.js";
import { CodeView } from "@md-code/components/code-view";
import { highlight } from "@md-code/follow-architecture/report/user-report/src/highlight.js";
import { inferToYaml } from "@md-code/follow-architecture/report/user-report/src/generate/infer.js";
import { describeQuery } from "@md-code/follow-architecture/report/user-report/src/utils/describe.js";
import { SCALAR_OPS } from "@md-code/follow-architecture/entities/operators.js";
import { groupBy } from "@md-code/follow-architecture/utils/group.js";
import { Section, Label, Arrow, Link, ArrowGlyph, Targets, Chip, Quote, Fix, FactLabel } from "./styles";
import type {
	EntitySummary,
	EntityExample,
	EntityAction,
} from "@md-code/follow-architecture/entities/overview/summaries.js";
import type { AccessGraph } from "@md-code/follow-architecture/entities/overview/graph.js";

const codeOf = (example: EntityExample | null): string | null => (example?.code ? example.code.lines.join("\n") : null);

// What code of THIS entity may reach: the graph edges it acts on, one row per
// kind, the targets deduped. An entity that declares no actions of its own would
// otherwise look like it does nothing.
type Outgoing = { kind: string; targets: string[] };
const outgoingOf = (entity: EntitySummary, graph: AccessGraph | null): Outgoing[] => {
	const acted = (graph?.edges ?? []).filter(
		(e) => (e.actorEntities ?? []).includes(entity.slug) && e.from !== e.to && e.toPath,
	);
	return groupBy(acted, (e) => e.kind).map(([kind, edges]) => ({
		kind,
		targets: [...new Set(edges.map((e) => e.toPath ?? ""))],
	}));
};

// The report template filled from the example printed right next to it — the
// sentence a reader would actually see, not a raw `{what}` placeholder.
type TemplateValues = Record<string, string>;
const fillOf =
	(values: TemplateValues) =>
	(text: string | null | undefined): string =>
		String(text ?? "").replace(/\{([A-Za-z]+)\}/g, (whole, key: string) =>
			values[key] != null && values[key] !== "" ? values[key] : whole,
		);

// One ts-morph fact as the grid shows it: the name it is stated about and the
// value demanded. The operator stays with the name (`exports.length >`), so a
// cell never loses whether a value is `> 0` or `= 0`.
type Fact = { name: string; value: string; mono: boolean };

// The operator spellings are the ENGINE's own (`SCALAR_OPS`), longest first so
// the two-word `is set` wins over `is`-shaped prefixes; a second copy of this
// vocabulary would drift from the describer it splits.
const OPS: readonly string[] = Object.values(SCALAR_OPS).sort((a, b) => b.length - a.length);

// A value that is not a plain number or boolean is a path/kind/identifier: it is
// code, so it is set in `Mono` and may wrap anywhere.
const PLAIN_VALUE = /^(true|false|-?\d+(\.\d+)?)$/;

// `describeQuery` line = `path op value`; this splits it into the two halves the
// grid needs, without touching the describer itself. A line this rule cannot
// read keeps its whole text as the value (the caller labels it by position).
const factOf = (line: string): Fact => {
	const cut = line.indexOf(" ");
	const path = cut < 0 ? "" : line.slice(0, cut);
	const rest = cut < 0 ? line : line.slice(cut + 1);
	const op = OPS.find((o) => rest === o || rest.startsWith(`${o} `));
	if (!op) return { name: path, value: rest, mono: false };
	const value = rest.slice(op.length).trim();
	if (!value) return { name: path, value: op, mono: false };
	return { name: `${path} ${op}`, value, mono: !PLAIN_VALUE.test(value) };
};

// The detection card: one grid cell per ts-morph fact, the infer YAML kept under
// it as the raw evidence a reader can check the cells against.
const InferCard = ({ entity }: { entity: EntitySummary }): React.JSX.Element => {
	const facts = (
		entity.infer ? (Array.isArray(entity.infer) ? entity.infer : [entity.infer]).flatMap(describeQuery) : []
	).map(factOf);
	return (
		<Section $wide>
			<Label>detected by (ts-morph facts)</Label>
			<StatGrid>
				{facts.map((f, i) => (
					<StatCell key={i}>
						<FactLabel>{f.name || `fact ${i + 1}`}</FactLabel>
						<StatValue>{f.mono ? <Mono>{f.value}</Mono> : f.value}</StatValue>
					</StatCell>
				))}
			</StatGrid>
			<CodeView
				highlight={highlight}
				title="architecture.yaml"
				lang="yaml"
				code={inferToYaml(entity.infer)}
				max="120px"
			/>
		</Section>
	);
};

// The real example card: the matched lines tinted, or the "no matches" note.
const ExampleCard = ({ example }: { example: EntityExample | null }): React.JSX.Element => {
	if (!example || !codeOf(example)) return <Subtle>no matches in this repository</Subtle>;
	return (
		<Section $wide>
			<Label>real example — matched lines tinted</Label>
			<CodeView
				highlight={highlight}
				tone="good"
				title={`${example.name} — ${example.file}:${example.line}`}
				code={codeOf(example)}
				max="230px"
				matched={example.matched ?? null}
			/>
		</Section>
	);
};

// One outgoing-reach row: this entity ──kind──▶ its targets.
const OutgoingCard = ({
	entity,
	outgoing,
}: {
	entity: EntitySummary;
	outgoing: readonly Outgoing[];
}): React.JSX.Element => (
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
	const via = action.scopeAccess?.length
		? `via ${action.scopeAccess.map((x) => x.segments.join(".")).join(" · ")}`
		: null;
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
const ReportCard = ({
	entity,
	fill,
}: {
	entity: EntitySummary;
	fill: (text: string | null | undefined) => string;
}): React.JSX.Element => (
	<Section $wide>
		<Label>reported when misfiled</Label>
		<Quote>{fill(entity.report?.message)}</Quote>
		{entity.report?.fix ? <Fix>→ {fill(entity.report.fix)}</Fix> : null}
	</Section>
);

export { codeOf, outgoingOf, fillOf, InferCard, ExampleCard, OutgoingCard, ActionsCard, ReportCard };
export type { Outgoing, TemplateValues };
