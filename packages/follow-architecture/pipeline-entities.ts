"use strict";

// The ENTITY-HOME phase: every candidate must fit its ENTITY's declared home. A
// entity says where its code may be declared; code of that entity anywhere else is
// reported with the place it belongs. ONE finding per entity per file — four
// helpers in one file are one decision, not four copies of the same sentence.

import { homesOf, placeFor, boxOfPlace, placeholdersOf } from "./entities/location";
import { fitsEntity } from "./nodes/finally";
import { asks } from "./report/asks";
import { findingFrom } from "./report/cli-report";
import { answerWhenAllPass } from "./utils/qualified";
import type { Arch } from "./entities/architecture";
import type { FileContext } from "./entities/context";
import type { Candidate } from "./entities/facts";
import type { Finding } from "./entities/findings";

// One misfit piece: its name and the line it starts on.
type Misfit = { name: string; line: number };

// Entities whose misfit is already said better by a RULE: a styled block outside
// `atoms/` is `styled-block-outside-atoms`' finding, and it names the destination
// (`belongs in packages/components/atoms/<Name>`) as well as the home. Reporting
// the same piece twice would be two voices on one decision.
const RULE_SPEAKS: ReadonlySet<string> = new Set(["atom"]);

// Is this candidate a misfit? An entity's report is about a NAME: an anonymous
// function is the argument or the body of something else, and naming it would
// produce a sentence with a hole in it. An entity nobody declares, or one with no
// home, restricts nothing. The guards are the shared qualified-answer walk;
// the home question is `fitsEntity`'s own.
const misfitEntityOf = (c: Candidate, arch: Arch, rel: string): string | null =>
	answerWhenAllPass(
		c,
		[
			(x) => Boolean(x.entity && arch.entities?.[x.entity] && x.name),
			(x) => homesOf(arch, x.entity ?? "").length > 0,
			(x) => !RULE_SPEAKS.has(x.entity ?? "") && !fitsEntity(x.entity ?? "", arch, rel),
		],
		(x) => x.entity ?? null,
	);

// The misfits by entity: every named candidate of a declared entity with homes,
// sitting outside every one of them.
const misfitsOf = (withEntities: readonly Candidate[], arch: Arch, rel: string): Map<string, Misfit[]> => {
	const misfits = new Map<string, Misfit[]>();
	for (const c of withEntities) {
		const entity = misfitEntityOf(c, arch, rel);
		if (!entity || !c.name) continue;
		misfits.set(entity, [...(misfits.get(entity) ?? []), { name: c.name, line: c.lines?.[0] ?? 1 }]);
	}

	return misfits;
};

// The reason a misfit is a misfit: the entity's own wording when the config has
// one (a clause, not a sentence — the subject and the place are the frame's
// job), else the plain statement of what the code is and what to fill in.
const whyOf = (
	entity: string,
	names: readonly string[],
	place: { path: string; concrete: boolean } | null,
	arch: Arch,
): string => {
	const own = arch.entities[entity].report;
	const ownMessage = typeof own === "object" && own !== null ? own.message : null;
	if (ownMessage) return ownMessage;
	// An entity with NO place for this file must not reach `place.path`: widening the
	// rules to `packages` put such a file in front of this line and it crashed.
	const fill =
		!place || place.concrete ? "" : `; fill ${placeholdersOf(place.path)} for the instance this code belongs to`;

	return `${names.length > 1 ? "They are" : "It is"} \`${entity}\` code${fill}.`;
};

// One entity's misfit finding: the demand and its sentence come from the ONE
// vocabulary in report/asks — "this code belongs elsewhere" is a `move`, said
// the same way here and in the folder check. The BOX the sentence names is
// resolved here, once, so the picture and the sentence cannot disagree.
const misfitFinding = (entity: string, found: readonly Misfit[], ctx: FileContext, arch: Arch): Finding => {
	const names = found.map((x) => x.name);
	const list = names.map((n) => `\`${n}\``).join(", ");
	// WHERE this code belongs — asked of the ONE implementation in homes, so
	// this message and the folder-level one can never name different places.
	const place = placeFor(arch, entity, ctx.rel);
	const where = place ? `\`${place.path}\`` : null;
	const report = asks.move({
		what: list,
		to: where,
		plural: names.length > 1,
		node: boxOfPlace(arch, place?.path),
		// The path WITHOUT backticks: the text decorates, the data does not.
		path: place?.path ?? null,
		// `findingFrom` substitutes `{what}` / `{destination}` from the vars below.
		why: whyOf(entity, names, place, arch),
	});

	return findingFrom({ report, line: found[0].line }, "entities", entity, `entity:${entity}:report`, {
		path: ctx.rel,
		what: names.join(", "),
		destination: place?.path ?? null,
	});
};

const checkEntityHomes = (withEntities: readonly Candidate[], ctx: FileContext, arch: Arch, out: Finding[]): void => {
	for (const [entity, found] of misfitsOf(withEntities, arch, ctx.rel))
		out.push(misfitFinding(entity, found, ctx, arch));
};

export { checkEntityHomes };
