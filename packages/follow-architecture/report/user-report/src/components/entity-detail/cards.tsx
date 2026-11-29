"use strict";

// The entity dashboard's cards: detection (the ts-morph facts as a list of rows,
// with the infer YAML under it), the real example, the outgoing reach, the
// incoming actions, and the report template filled from the example. Each card is
// the design system's `Surface`; its rows are `Stack`/`Row`, its text `MonoText` /
// `PlainText`, its code `CodeView` — this module owns the wiring only.

import React from "react";
import { CodeView } from "@md-code/components/code-view";
import { MonoText } from "@md-code/components/mono-text";
import { PlainText } from "@md-code/components/typography";
import { Stack } from "@md-code/components/stack";
import { SubtleText } from "@md-code/components/subtle-text";
import { Surface } from "@md-code/components/surface";
import { highlight } from "@md-code/follow-architecture/report/user-report/src/highlight";
import { inferToYaml } from "@md-code/follow-architecture/report/user-report/src/generate/infer";
import { describeQuery } from "@md-code/follow-architecture/report/user-report/src/utils/describe";
import { SCALAR_OPS } from "@md-code/follow-architecture/entities/operators";
import { isList, isObj, type FieldValue } from "@md-code/follow-architecture/utils/field";
import { groupBy } from "@md-code/follow-architecture/utils/group";
import { FactRow, Arrow, Link, ArrowGlyph, Targets, Chip } from "./styles";
import type {
	EntitySummary,
	EntityExample,
	EntityAction,
} from "@md-code/follow-architecture/entities/overview/summaries";
import type { AccessGraph } from "@md-code/follow-architecture/entities/overview/graph";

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

// One ts-morph fact as the list shows it: the name it is stated about and the
// value demanded. The operator stays with the name (`exports.length >`), so a
// row never loses whether a value is `> 0` or `= 0`.
type Fact = { name: string; value: string; long: boolean };

// The operator spellings are the ENGINE's own (`SCALAR_OPS`), longest first so
// the two-word `is set` wins over `is`-shaped prefixes; a second copy of this
// vocabulary would drift from the describer it splits.
const OPS: readonly string[] = Object.values(SCALAR_OPS).sort((a, b) => b.length - a.length);

// A value that is a GROUP, a list or a record (`or = [...]`, `kind = {...}`) is
// printed by the describer as one `JSON.stringify` run: reparsed here so the row
// can lay it out one key per line. `null` for a plain word (`true`, `is set`).
const structuredOf = (value: string): string | null => {
	try {
		const parsed: FieldValue = JSON.parse(value);
		return isObj(parsed) || isList(parsed) ? JSON.stringify(parsed, null, 2) : null;
	} catch {
		return null;
	}
};

// `describeQuery` line = `path op value`; this splits it into the two halves the
// list needs, without touching the describer itself. A line this rule cannot
// read keeps its whole text as the value (the caller labels it by position).
const factOf = (line: string): Fact => {
	const cut = line.indexOf(" ");
	const path = cut < 0 ? "" : line.slice(0, cut);
	const rest = cut < 0 ? line : line.slice(cut + 1);
	const op = OPS.find((o) => rest === o || rest.startsWith(`${o} `));
	if (!op) return { name: path, value: rest, long: false };
	const value = rest.slice(op.length).trim();
	if (!value) return { name: path, value: op, long: false };
	const structured = structuredOf(value);
	return { name: `${path} ${op}`, value: structured ?? value, long: structured !== null };
};

// The detection card: one ROW per ts-morph fact — its name in a fixed column, its
// value across the rest of the card — with the infer YAML kept under it as the raw
// evidence a reader can check the rows against. A structured value (a group, a
// list, a record) is `CodeView`'s code, not a paragraph: it keeps one key per line
// and scrolls inside its own 320px.
const InferCard = ({ entity }: { entity: EntitySummary }): React.JSX.Element => {
	const facts = (
		entity.infer ? (Array.isArray(entity.infer) ? entity.infer : [entity.infer]).flatMap(describeQuery) : []
	).map(factOf);
	return (
		<Surface heading="Detected by (ts-morph facts)">
			<Stack>
				{facts.map((f, i) => (
					<FactRow key={i}>
						<MonoText $tone="dim" $size="regular">
							{f.name || `fact ${i + 1}`}
						</MonoText>
						{f.long ? (
							<CodeView highlight={highlight} lang="json" code={f.value} max="320px" />
						) : (
							<PlainText>{f.value}</PlainText>
						)}
					</FactRow>
				))}
				<CodeView
					highlight={highlight}
					title="architecture.yaml"
					lang="yaml"
					code={inferToYaml(entity.infer)}
					max="480px"
				/>
			</Stack>
		</Surface>
	);
};

// The real example card: the matched lines tinted, or the "no matches" note.
const ExampleCard = ({ example }: { example: EntityExample | null }): React.JSX.Element => {
	if (!example || !codeOf(example)) return <SubtleText>no matches in this repository</SubtleText>;
	return (
		<Surface heading="Real example — matched lines tinted">
			<CodeView
				highlight={highlight}
				tone="good"
				title={`${example.name} — ${example.file}:${example.line}`}
				code={codeOf(example)}
				max="230px"
				matched={example.matched ?? null}
			/>
		</Surface>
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
	<Surface heading="What this entity's code may do">
		<Stack>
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
		</Stack>
	</Surface>
);

// One incoming-action row: who ──kind──▶ this entity (checked as …, via …).
const ActionRow = ({ entity, action }: { entity: EntitySummary; action: EntityAction }): React.JSX.Element => {
	const from = action.from.length ? action.from.join(" | ") : "nobody";
	const via = action.scopeAccess?.length
		? `via ${action.scopeAccess
				.map((x) => (x.segments.length ? x.segments.join(".") : `(value: ${String(x.type ?? "").split(".").pop()})`))
				.join(" · ")}`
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
	<Surface heading="What may be done with this entity, and by whom">
		<Stack>
			{(entity.actions ?? []).map((a) => (
				<ActionRow key={a.kind} entity={entity} action={a} />
			))}
		</Stack>
	</Surface>
);

// The report card: the message template filled from the example, and its fix.
const ReportCard = ({
	entity,
	fill,
}: {
	entity: EntitySummary;
	fill: (text: string | null | undefined) => string;
}): React.JSX.Element => (
	<Surface heading="Reported when misfiled">
		<PlainText>{fill(entity.report?.message)}</PlainText>
		{entity.report?.fix ? <PlainText $tone="dim">→ {fill(entity.report.fix)}</PlainText> : null}
	</Surface>
);

export { codeOf, outgoingOf, fillOf, InferCard, ExampleCard, OutgoingCard, ActionsCard, ReportCard };
export type { Outgoing, TemplateValues };
