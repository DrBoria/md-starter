"use strict";

// THE PROJECT'S IMPORT ALIASES AS A VALUE OBJECT: a bare import name and the
// folder it stands for, exactly as a project declares them outside TypeScript.
// This folder owns the shape, the JSON schema ESLint validates against, and the
// one translation from an alias-prefixed path to the path it stands for; the
// parser inside `index/worker` receives the same list unchanged.

import path from "node:path";

import type { ImportAlias } from "@md-code/utils/fs/aliases";

export type { ImportAlias };

/** A plain object: the shape one declared alias has. */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** One declared alias, or `null` when the entry is not a `{ name, location }` pair. */
const aliasOf = (value: unknown): ImportAlias | null => {
	if (!isRecord(value)) return null;
	const name = typeof value.name === "string" ? value.name.trim() : "";
	const location = typeof value.location === "string" ? value.location.trim() : "";

	return name === "" || location === "" ? null : { name, location };
};

/** The JSON schema of the alias list: ESLint validates a configuration against this. */
export const aliasesSchema = (): Record<string, unknown> => ({
	type: "array",
	items: {
		type: "object",
		properties: { name: { type: "string" }, location: { type: "string" } },
		required: ["name", "location"],
		additionalProperties: false,
	},
});

/** The aliases a configuration declares, each one validated and trimmed; a malformed entry is dropped. */
export const aliasesOf = (value: unknown): readonly ImportAlias[] => {
	if (!Array.isArray(value)) return [];
	const aliases: ImportAlias[] = [];
	for (const entry of value) {
		const alias = aliasOf(entry);
		if (alias !== null) aliases.push(alias);
	}

	return aliases;
};

/**
 * The path an entry stands for: `ui` and `ui/Button` are read through the alias
 * `ui`, everything else is returned as spelled. A relative result is resolved
 * against `root`; an absolute location is left as it is.
 */
export const aliasPathOf = (entry: string, aliases: readonly ImportAlias[], root: string): string => {
	for (const alias of aliases) {
		if (entry === alias.name) return path.resolve(root, alias.location);
		if (entry.startsWith(`${alias.name}/`)) return path.resolve(root, alias.location, entry.slice(alias.name.length).replace(/^\//, ""));
	}

	return entry;
};
