"use strict";

// ONE vocabulary for the architecture's aliases: what a specifier names, where it
// points, and how a config pattern that starts with `@` becomes a repo path. Its
// four consumers — the import resolver, node names/children, rule `where`/`ignore`
// and `location` filters — ask these functions and nothing else, so the alias map
// and the packages' `exports` are read in exactly one place.
//
// Without a scanned set (the config is built before the repo is scanned) only the
// plain reading is available: `@pkg` is the package folder, `@pkg/x` the folder
// under it. With `{ repoRoot, repoFiles }` a subpath also goes through the
// package's manifest and lands on the source its artifact was built from.

import { notice } from "@md-code/follow-architecture/report/notices";
import * as configError from "@md-code/follow-architecture/report/configErrors";
import {
	exportsPath,
	folderOf,
	isFile,
	manifestOf,
	norm,
	publicSources,
	sourceOf,
	typesVersionPath,
	type Manifest,
} from "@md-code/follow-architecture/utils/packages";
import { isList, isObj, type FieldValue } from "@md-code/follow-architecture/utils/field";

// The `aliases` map of the architecture: alias → folder or entry file.
type Aliases = Record<string, string>;

// A specifier → the alias it starts with, and the subpath it asks that alias for.
// The LONGEST name wins, so `@md/x` never claims the `@md/xy/z` of `@md/xy`.
type Alias = { name: string; rest: string };
const splitAlias = (aliases: Aliases | null | undefined, specifier: string): Alias | null => {
	const s = String(specifier ?? "");
	let name: string | null = null;
	for (const candidate of Object.keys(aliases ?? {})) {
		if (s !== candidate && !s.startsWith(`${candidate}/`)) continue;
		if (name == null || candidate.length > name.length) name = candidate;
	}
	if (name == null) return null;

	return { name, rest: s.slice(name.length).replace(/^\//, "") };
};

// A PLACE: the folders and the files one specifier stands for.
type Placement = { dirs: string[]; files: string[] };

// What a locator may know about the run.
type AliasScope = { repoRoot?: string | null; repoFiles?: readonly string[] };

const isStars = (rest: string): boolean => rest.length > 0 && /^\*(?:\/\*)*$/.test(rest);

// `@pkg/*` — every public source of the package, for a package that has no
// folders to walk. Only a scanned set can answer it.
const starredPlace = (
	folder: string,
	manifest: Manifest | null,
	repoFiles: readonly string[],
): Placement | null => {
	const sources = publicSources(folder, manifest, repoFiles);

	return sources.length ? { dirs: [], files: sources } : null;
};

// A subpath the package's manifest describes: the source its artifact was built
// from. A manifest entry no scanned file mirrors is STALE — the architecture would
// silently see nothing there, so it says so once.
type Subpath = { name: string; folder: string; rest: string; manifest: Manifest | null; repoFiles?: readonly string[] };

const artifactPlace = ({ name, folder, rest, manifest, repoFiles }: Subpath): Placement => {
	const folderReading: Placement = { dirs: [`${folder}/${rest}`], files: [] };
	const artifact = exportsPath(manifest, rest) ?? typesVersionPath(manifest, rest);
	if (artifact == null || !repoFiles) return folderReading;
	const source = sourceOf(folder, artifact, repoFiles);
	if (source) return { dirs: [], files: [source] };
	notice(
		`the alias ${name}/${rest} points at ${norm(artifact)}, which no scanned file mirrors`,
		"the package's `exports` names that file but the package has no source for it — the import resolves to nothing the architecture can see",
	);

	return folderReading;
};

// Where an alias subpath points: the package's public entry when its manifest
// names one, otherwise the folder (or file) under the alias target.
const locateAlias = (
	aliases: Aliases | null | undefined,
	name: string,
	rest: string,
	scope: AliasScope = {},
): Placement | null => {
	const target = aliases?.[name];
	if (target == null) return null;
	const folder = folderOf(target);
	if (!rest) return { dirs: [folder], files: isFile(target) ? [norm(target)] : [] };

	const manifest = manifestOf(scope.repoRoot, folder);
	const repoFiles = scope.repoFiles;
	const starred = repoFiles && isStars(rest) ? starredPlace(folder, manifest, repoFiles) : null;

	return starred ?? artifactPlace({ name, folder, rest, manifest, repoFiles });
};

// A CONFIG pattern (`@pkg/**`, `@pkg/chip`, `@pkg/themes`) → the repo place(s) it
// stands for, absolute. `null` when the specifier is not an alias at all.
const placesOf = (
	aliases: Aliases | null | undefined,
	specifier: string,
	scope: AliasScope = {},
): string[] | null => {
	const alias = splitAlias(aliases, specifier);
	if (!alias) return null;
	const place = locateAlias(aliases, alias.name, alias.rest, scope);
	const places = [...(place?.dirs ?? []), ...(place?.files ?? [])];
	if (!places.length) return [`${folderOf(String(aliases?.[alias.name] ?? ""))}/${alias.rest}`];

	return places;
};

// The ONE place a specifier names, when the caller needs a single string (a node's
// name, a child): the package folder when the alias has one, else the entry file.
const primaryPlace = (
	aliases: Aliases | null | undefined,
	specifier: string,
	scope: AliasScope = {},
): string | null => {
	const alias = splitAlias(aliases, specifier);
	if (!alias) return null;
	const place = locateAlias(aliases, alias.name, alias.rest, scope);
	if (place == null) return null;

	return place.dirs[0] ?? place.files[0] ?? null;
};

// A PREFIX pattern (`@md/utils/`) names a FOLDER and everything under it, so only
// folders answer it: the alias's entry file is not one.
const folderPlace = (aliases: Aliases | null | undefined, specifier: string, scope: AliasScope): string => {
	const alias = splitAlias(aliases, specifier);
	if (!alias) {
		if (!specifier.startsWith("@")) return specifier;
		throw configError.unknownAlias({ specifier, known: Object.keys(aliases ?? {}) });
	}
	const place = locateAlias(aliases, alias.name, alias.rest, scope);
	const folder = folderOf(String(aliases?.[alias.name] ?? ""));

	return place?.dirs[0] ?? (alias.rest ? `${folder}/${alias.rest}` : folder);
};

// A CONFIG pattern → the repo path it stands for: one path when the alias names
// one place, a brace alternation when it names several. A `@`-specifier that is
// NOT an alias is a config error — it would silently match nothing. A trailing
// `/` is a PREFIX (`startsWith: "@md/utils/"`), not a glob: it must survive, or
// the filter would widen from `utils/*` to `utils*` and swallow `utils-uniqueness`.
const expandPattern = (aliases: Aliases | null | undefined, pattern: string, scope: AliasScope = {}): string => {
	const s = String(pattern ?? "");
	if (s.endsWith("/")) return `${folderPlace(aliases, s.slice(0, -1), scope)}/`;
	const places = placesOf(aliases, s, scope);
	if (!places) {
		if (!s.startsWith("@")) return s;
		throw configError.unknownAlias({ specifier: s, known: Object.keys(aliases ?? {}) });
	}

	return places.length === 1 ? places[0] : `{${places.join(",")}}`;
};

// Only a `location` subtree names PLACES. A filter's other strings are values
// (`equals: "@angular/core"` names a package, not a file), so they stay as written.
const LOCATION_KEY = "location";

const rewritePatterns = (value: FieldValue, aliases: Aliases | null | undefined, inside: boolean): FieldValue => {
	if (typeof value === "string") return inside ? expandPattern(aliases, value) : value;
	if (isList(value)) return value.map((item) => rewritePatterns(item, aliases, inside));
	if (!isObj(value)) return value;
	const out: { [key: string]: FieldValue } = {};
	for (const [key, item] of Object.entries(value)) {
		out[key] = rewritePatterns(item, aliases, inside || key === LOCATION_KEY);
	}

	return out;
};

// A filter with every `location` pattern expanded. A filter is plain data, so the
// rewrite is a copy — the raw config stays as written.
const expandLocationFilters = (filter: FieldValue, aliases: Aliases | null | undefined): FieldValue =>
	rewritePatterns(filter, aliases, false);

export { splitAlias, locateAlias, placesOf, primaryPlace, expandPattern, expandLocationFilters };
export type { Aliases, AliasScope, Placement };
