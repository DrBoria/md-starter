"use strict";

// THE BASE CONFIG VALUE OBJECT of sections 1.2 and 5.1: one synchronous entry
// point answers the whole question "are these raw options valid for this rule,
// and what is the resolved configuration". It owns six base keys — `files`,
// `aliases`, `tsconfig`, `overviewPath`, `concurrency`, `memory` — the strict
// schema a rule's option object is checked against, the alias resolution, and
// the four configuration hashes of section 5.1.
//
// A product never builds a schema and never merges options itself: it passes
// its own defaults and the extras its keys need to `configSchema`, hands the
// result to ESLint as the rule's `schema`, and the controller resolves raw
// options once through `resolveConfig`. An unknown key — at the top level or
// nested — is an immediate error whose message is the DICTIONARY of every key
// allowed at that place, each with its description.
//
// No freezing anywhere: the resolved configuration is an immutable COPY that
// `structuredClone` accepts.

import type { Json } from "@md-code/utils/hash";
import { decisionConfigHash, faYamlHash, filterConfigHash, matcherConfigHash } from "@md-code/utils/hash/config";

import { aliasesOf } from "./aliases";
import { baseDefaults, baseDescriptions, baseShapes, progressPacing } from "./defaults";
import type { BaseOptionValues } from "./defaults";

export { aliasesOf } from "./aliases";
export type { ImportAlias } from "./aliases";
export { baseDefaults } from "./defaults";
export type { BaseOptionValues, MemoryBudget, WorkerCounts } from "./defaults";
export { rootRelativeFolders } from "./paths";

/** The keys every rule has, whatever it adds on top. */
export type BaseConfig = BaseOptionValues;

/** The base config: a product spreads its own keys over this object. */
export const baseConfig: BaseConfig = baseDefaults;

/** The config shape `rule/` reads; a product's config extends it. */
export type RuleConfigShape = BaseConfig & { readonly progress?: boolean };

/** The two ids a rule may report an index that is not ready under. */
export const NOTICE_MESSAGES = { indexBuilding: "{{progress}}", indexFailed: "{{reason}}" } as const;

/** How a cold pass's progress line is paced. */
export const PROGRESS = progressPacing;

/** What a product adds to the base option tree: shapes wider than a default, closed vocabularies, one sentence per own key. */
export type OptionExtras = {
	/** A key whose accepted forms are wider than its default: the schema that replaces the derived one. */
	readonly shapes?: Readonly<Record<string, Record<string, unknown>>>;
	/** A key whose values are a closed vocabulary. */
	readonly enums?: Readonly<Record<string, readonly string[]>>;
	/** One sentence per own key (a dotted path for a nested key), for the unknown-key dictionary. */
	readonly descriptions?: Readonly<Record<string, string>>;
};

/** A JSON-schema node: the shape this layer both derives and validates with. */
type SchemaNode = Record<string, unknown>;

/** A plain object: the shape a caller writes an override with. */
const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const prototype: unknown = Object.getPrototypeOf(value);

	return prototype === Object.prototype || prototype === null;
};

/** The type a caller's value has, in JSON-schema spelling. */
const typeNameOf = (value: unknown): string => {
	if (value === null) return "null";
	if (Array.isArray(value)) return "array";

	return typeof value;
};

/** The description of a key whose author stated none: what the key holds. */
const fallbackDescription = (value: unknown): string => {
	if (value === null || typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
		return `default: ${JSON.stringify(value)}`;
	}
	if (Array.isArray(value)) return value.length ? `default: ${JSON.stringify(value)}` : "a list, empty by default";

	return `an object with keys: ${Object.keys(value as Record<string, unknown>).join(", ")}`;
};

/** The schema of one default value. `null` is "a value or nothing". */
const schemaValueOf = (
	path: string,
	value: unknown,
	shapes: Readonly<Record<string, SchemaNode>>,
	enums: Readonly<Record<string, readonly string[]>>,
	descriptions: Readonly<Record<string, string>>,
): SchemaNode => {
	if (value === null) return { type: ["string", "null"] };
	if (Array.isArray(value)) {
		const [first] = value;
		const items = value.length ? schemaValueOf(`${path}[]`, first, shapes, enums, descriptions) : { type: "string" };

		return { type: "array", items };
	}
	if (typeof value === "object" && value !== null) return objectSchemaOf(value as Record<string, unknown>, path, shapes, enums, descriptions);

	return { type: typeof value };
};

/** The closed option tree at one place: one property per default, each with a description. */
const objectSchemaOf = (
	values: Record<string, unknown>,
	prefix: string,
	shapes: Readonly<Record<string, SchemaNode>>,
	enums: Readonly<Record<string, readonly string[]>>,
	descriptions: Readonly<Record<string, string>>,
): SchemaNode => {
	const properties: Record<string, SchemaNode> = {};
	for (const [key, value] of Object.entries(values)) {
		const path = prefix === "" ? key : `${prefix}.${key}`;
		const description = descriptions[path] ?? fallbackDescription(value);
		const shape = shapes[path];
		if (shape !== undefined) {
			properties[key] = { ...shape, description };
			continue;
		}
		const vocabulary = enums[path] === undefined ? {} : { enum: [...enums[path]] };
		properties[key] = { ...schemaValueOf(path, value, shapes, enums, descriptions), ...vocabulary, description };
	}

	// A closed tree: an unknown key is refused by the schema itself. The
	// resolver's dictionary (`resolveConfig`) still turns the same place into a
	// message that carries every allowed key and its description.
	return { type: "object", properties, additionalProperties: false };
};

/**
 * The ESLint schema of a rule's one option object: the base keys plus the
 * product's own, each with a description. This is the ONE place a rule's
 * schema is built.
 */
export const configSchema = <T extends object>(defaults: T, extras: OptionExtras = {}): SchemaNode => {
	const values: Record<string, unknown> = { ...baseDefaults, ...(defaults as Record<string, unknown>) };

	return objectSchemaOf(
		values,
		"",
		{ ...baseShapes, ...(extras.shapes ?? {}) },
		extras.enums ?? {},
		{ ...baseDescriptions, ...(extras.descriptions ?? {}) },
	);
};

/** A schema node's declared types, in JSON-schema spelling. */
const typesOf = (node: SchemaNode): readonly string[] => {
	const declared = node.type;
	if (typeof declared === "string") return [declared];

	return Array.isArray(declared) ? declared.filter((item): item is string => typeof item === "string") : [];
};

/** Whether a value has a declared JSON-schema type; `integer` is a whole number. */
const hasType = (type: string, value: unknown): boolean => {
	const name = typeNameOf(value);
	if (type === name) return true;

	return type === "integer" && name === "number" && Number.isInteger(value);
};

/** Whether a value is one the schema node accepts at its own level. */
const accepts = (node: SchemaNode, value: unknown): boolean => {
	if (Array.isArray(node.enum)) return (node.enum as readonly unknown[]).includes(value);
	if (Array.isArray(node.anyOf)) return node.anyOf.some((branch) => isPlainRecord(branch) && accepts(branch, value));
	const types = typesOf(node);

	return types.length ? types.some((type) => hasType(type, value)) : true;
};

/** Every key a place allows, with the description the schema carries for it. */
const dictionaryOf = (properties: Record<string, unknown>): string =>
	Object.entries(properties)
		.map(([key, node]) => `${key} (${isPlainRecord(node) ? String(node.description ?? "") : ""})`)
		.join(", ");

/** The place an error names: the root is `options`, a nested place its dotted path. */
const labelOf = (where: string): string => where.replace(/^options\.?/, "") || "options";

/** One place's option object against its schema: an unknown key is the dictionary, a wrong type is named. */
const assertShape = (node: SchemaNode, value: unknown, where: string): void => {
	const properties = isPlainRecord(node.properties) ? node.properties : null;
	if (properties !== null) {
		if (!isPlainRecord(value)) throw new Error(`options: ${labelOf(where)} must be an object`);
		for (const [key, entry] of Object.entries(value)) {
			const child = properties[key];
			if (child === undefined) throw new Error(`options: unknown key "${key}" in ${labelOf(where)} — allowed keys: ${dictionaryOf(properties)}`);
			assertShape(isPlainRecord(child) ? child : {}, entry, `${where}.${key}`);
		}

		return;
	}
	if (!accepts(node, value)) throw new Error(`options: ${labelOf(where)} must be ${typesOf(node).join(" or ") || "a supported value"}`);
	if (Array.isArray(value) && isPlainRecord(node.items)) {
		for (const [index, entry] of value.entries()) assertShape(node.items, entry, `${where}[${index}]`);
	}
};

/** The caller's values over the defaults: a key left out is the default, a nested object merges at every depth. */
const mergedValues = (base: Record<string, unknown>, given: Record<string, unknown>): Record<string, unknown> => {
	const merged: Record<string, unknown> = { ...base };
	for (const [key, value] of Object.entries(given)) {
		if (value === undefined) continue;
		const fallback = base[key];
		merged[key] = isPlainRecord(value) && isPlainRecord(fallback) ? mergedValues(fallback, value) : value;
	}

	return merged;
};

/**
 * The ONE synchronous entry point: raw rule options and the product's own
 * defaults in, the resolved configuration out. The options are checked against
 * the strict schema (an unknown key, nested or not, names every allowed key
 * with its description), the aliases are resolved through the alias module, and
 * the answer is an immutable copy `structuredClone` accepts.
 */
export const resolveConfig = <T extends object>(defaults: T, schema: unknown, raw: unknown): T => {
	const node = isPlainRecord(schema) ? schema : {};
	const given = raw === undefined || raw === null ? {} : raw;
	if (!isPlainRecord(given)) throw new Error("options: expected an object of rule options");
	assertShape(node, given, "options");
	const merged = mergedValues(defaults as Record<string, unknown>, given);
	if (Array.isArray(merged.aliases)) merged.aliases = aliasesOf(merged.aliases);

	// A COPY, never a frozen object: worker threads receive it through structuredClone.
	const clone = structuredClone(merged);

	return Object.assign({} as T, clone);
};

/** The three groups of options whose changes invalidate three different caches of section 7. */
export type ConfigHashGroups = {
	/** The filter's options: the canon folders and the pairs declared known. */
	readonly filter: readonly string[];
	/** The matcher's options: only the ones that change the raw metric. */
	readonly matcher: readonly string[];
	/** The decision's options: the weights, the evidence rubric and the thresholds. */
	readonly decision: readonly string[];
};

/** The four configuration hashes of section 5.1, verbatim. */
export type ConfigHashes = {
	readonly filterHash: string;
	readonly matcherHash: string;
	readonly decisionHash: string;
	readonly yamlHash?: string;
};

/** A configuration value as JSON: what a hash can spell. */
const asJson = (value: unknown): Json => {
	if (value === null) return null;
	if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
	if (Array.isArray(value)) return value.map((item) => asJson(item));
	if (typeof value === "object") {
		return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, asJson(item)]));
	}

	return String(value);
};

/** The named options that exist in a configuration, as JSON. */
const pickedJson = (config: Readonly<Record<string, unknown>>, keys: readonly string[]): Json =>
	asJson(Object.fromEntries(keys.filter((key) => key in config).map((key) => [key, config[key]])));

/**
 * One resolved configuration → its four hash parts: the filter options, the
 * matcher options, the decision options, and — when a rule compiles a YAML file
 * — that file's own text. The hashing itself lives in
 * `@md-code/utils/hash/config`.
 */
export const configHashes = (config: Readonly<Record<string, unknown>>, groups: ConfigHashGroups, yamlText?: string): ConfigHashes => ({
	filterHash: filterConfigHash(pickedJson(config, groups.filter)),
	matcherHash: matcherConfigHash(pickedJson(config, groups.matcher)),
	decisionHash: decisionConfigHash(pickedJson(config, groups.decision)),
	...(yamlText === undefined ? {} : { yamlHash: faYamlHash(yamlText) }),
});
