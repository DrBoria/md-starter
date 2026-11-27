"use strict";

// Entity ↔ place: is this file a home for that entity, and which paths may an
// action's `from:` list name.

import { fillTemplate, homesOf, entityFitsAt } from "@md-code/follow-architecture/entities/location.js";
import { admitsWhenNoneReject } from "@md-code/follow-architecture/utils/gate.js";
import type { Arch, WhereEntry } from "@md-code/follow-architecture/entities/architecture.js";
import type { Caps } from "@md-code/follow-architecture/entities/location/where.js";

// Does this file sit in one of the entity's homes? The home question is the ONE
// implementation in `entities/location/homes` (`entityFitsAt`, asked through the
// shared `where` grammar). The two exemptions are the shared gate: an entity
// nobody declares, or one with no home, restricts nothing — when neither
// rejection fires, the home answer decides.
const fitsEntity = (entitySlug: string, arch: Arch, rel: string): boolean =>
	!admitsWhenNoneReject(entitySlug, [(slug) => !arch.entities?.[slug], (slug) => !homesOf(arch, slug).length]) ||
	entityFitsAt(arch, entitySlug, rel);

// One place an action's `where` entry allows: the entity it names (if any), the
// concrete paths, and the rule's own qualifiers.
type AllowedPlace = { entity: string | null; paths: string[]; anywhere?: boolean; same?: boolean; filter?: boolean };

const entityPlace = (entry: WhereEntry, arch: Arch, targetCaps: Caps | null): AllowedPlace => {
	const homes = homesOf(arch, entry.entity ?? "");
	const paths = homes.map((h) => fillTemplate(h.template, null, targetCaps)).filter((p): p is string => Boolean(p));
	// `same: true` is part of the RULE, not decoration: an orchestrator may
	// call an action only inside its own feature. The message has to say so,
	// or it reads as "orchestrators may not call actions at all".
	return { entity: entry.entity ?? null, paths, anywhere: !homes.length, same: Boolean(entry.same) };
};

const nodePlace = (entry: WhereEntry, arch: Arch, targetCaps: Caps | null): AllowedPlace => {
	const path = fillTemplate(arch.nodes?.bySlug?.[entry.node ?? ""]?.path, null, targetCaps);

	return { entity: null, paths: path ? [path] : [] };
};

const allowedPlaces = (
	entries: WhereEntry[] | null | undefined,
	arch: Arch,
	targetCaps: Caps | null,
): AllowedPlace[] => {
	const out: AllowedPlace[] = [];
	for (const entry of entries ?? []) {
		if (entry.type === "entity") out.push(entityPlace(entry, arch, targetCaps));
		else if (entry.type === "node") out.push(nodePlace(entry, arch, targetCaps));
		else if (entry.type === "glob") out.push({ entity: null, paths: entry.glob ? [entry.glob] : [] });
		else out.push({ entity: null, paths: [], filter: true });
	}

	return out;
};

export { fitsEntity, allowedPlaces };
export type { AllowedPlace };
