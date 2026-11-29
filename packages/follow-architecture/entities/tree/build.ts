"use strict";

// Nodes → path variants (one per parent) + the entity homes they imply.

import { nodePrefixRe, compileChild, entitiesOf } from "@md-code/follow-architecture/nodes/children";
import { SCHEMA } from "@md-code/follow-architecture/entities/schema";
import { keyedDefs } from "@md-code/follow-architecture/utils/keyed";
import { primaryPlace } from "@md-code/follow-architecture/utils/aliases";
import * as configError from "@md-code/follow-architecture/report/configErrors";
import type {
	ArchChild,
	ArchNode,
	ArchNodes,
	ArchVariant,
	ArchClaim,
	RawNode,
	RawNodes,
	EntityHome,
} from "@md-code/follow-architecture/entities/architecture";

// A regex that never matches — the placeholder `re` of a node before its path is
// resolved. Overwritten in the same pass that computes the real one.
const NEVER = /(?!)/;

// A node's declared parent(s) as a list; the root is `[null]`.
const parentsOf = (parent: string | string[] | null | undefined): (string | null)[] => {
	if (Array.isArray(parent)) return parent;
	return parent ? [parent] : [null];
};

type Aliases = Record<string, string>;

// A node's `name` is a segment under its parent — unless it is an ALIAS
// SPECIFIER: `@md-code/sections` names the package's own folder, so the node
// sits there whatever its parent's path is (the parent still says where it sits
// in the tree, and other nodes still address it by slug).
const aliasedName = (name: string, aliases: Aliases): string => {
	if (!String(name).startsWith("@")) return name;
	const place = primaryPlace(aliases, name);
	if (place == null) throw configError.unknownAlias({ specifier: name, known: Object.keys(aliases ?? {}) });

	return place;
};

type PathBearing = Pick<RawNode, "parent" | "name">;
const variantsOf = (n: PathBearing, parentPaths: Record<string, string>, aliases: Aliases = {}): ArchVariant[] => {
	const name = aliasedName(n.name, aliases);

	return parentsOf(n.parent).map((p) => {
		const base = p == null ? null : parentPaths[p];
		// An aliased name is a repo path already; the parent does not prefix it.
		const path =
			name !== n.name || base == null || base === "." ? name : `${base}/${name}`;
		const { re, names, literalLen, isFile } = nodePrefixRe(path);
		return { path, re, names, literalLen, isFile };
	});
};

const NODE_KEYS = new Set(SCHEMA.node);

const make = (n: RawNode): ArchNode => {
	for (const key of Object.keys(n)) {
		if (NODE_KEYS.has(key)) continue;
		throw configError.unknownNodeKey({ node: n.slug, key });
	}
	return {
		slug: n.slug ?? "",
		name: n.name,
		parent: n.parent,
		parents: parentsOf(n.parent),
		children: (n.children ?? []).map(compileChild),
		// `entity:` on the node itself = the whole folder is that code (its `**`).
		entities: entitiesOf(n),
		report: n.report,
		variants: [],
		path: "",
		re: NEVER,
		prefixRe: NEVER,
		prefixNames: [],
		literalLen: 0,
		isFile: false,
	};
};

// The list-or-map walk is the shared `keyedDefs` core; a node def is what the
// tree validates afterwards.
const listOf = (nodes: RawNodes | null | undefined): RawNode[] =>
	keyedDefs(nodes).filter((n): n is RawNode => n != null);

const indexBySlug = (all: ArchNode[]): Record<string, ArchNode> =>
	Object.fromEntries(all.map((n): [string, ArchNode] => [n.slug, n]));

const validateParents = (all: ArchNode[], bySlug: Record<string, ArchNode>): void => {
	for (const n of all) {
		for (const p of n.parents) {
			if (p != null && !bySlug[p]) throw configError.unknownNodeParent({ node: n.slug, parent: p });
		}
	}
};

// Resolve every node's path variants (one per declared parent).
const resolveVariants = (all: ArchNode[], bySlug: Record<string, ArchNode>, aliases: Aliases): void => {
	const resolvedPath: Record<string, string> = {};
	const resolvePath = (n: ArchNode): string => {
		if (resolvedPath[n.slug] != null) return resolvedPath[n.slug];
		const parentPaths: Record<string, string> = {};
		for (const p of n.parents) if (p != null) parentPaths[p] = resolvePath(bySlug[p]);
		n.variants = variantsOf(n, parentPaths, aliases);
		resolvedPath[n.slug] = n.variants[0].path;
		return resolvedPath[n.slug];
	};
	for (const n of all) resolvePath(n);
};

// A child named by an alias specifier names a PLACE, written as a path relative
// to the node's own folder: `@md-code/styles` inside `packages` IS the child
// `styles`, and `@md-code/components/*` is one child matching any public source
// of that package. A place outside the node is not a child of it at all.
const aliasChildName = (name: string, nodePath: string, aliases: Aliases, node: string): string => {
	if (!String(name).startsWith("@")) return name;
	const place = primaryPlace(aliases, name);
	if (place == null) throw configError.unknownAlias({ specifier: name, known: Object.keys(aliases ?? {}) });
	if (place === nodePath) {
		throw configError.aliasOutsideNode({ node, child: name, place });
	}
	if (!place.startsWith(`${nodePath}/`)) throw configError.aliasOutsideNode({ node, child: name, place });

	return place.slice(nodePath.length + 1);
};

// Alias children are compiled here, where the node's own path is known.
const resolveAliasChildren = (all: ArchNode[], aliases: Aliases): void => {
	for (const n of all) {
		for (const child of n.children) {
			const name = child.name ?? "";
			if (!name.startsWith("@")) continue;
			const compiled = compileChild(aliasChildName(name, n.variants[0].path, aliases, n.slug));
			child.name = compiled.name;
			child.re = compiled.re;
			child.captures = compiled.captures;
			child.folder = compiled.folder;
		}
	}
};

// `{ node: slug }` children borrow the referenced node's own name template.
const resolveNodeChildren = (all: ArchNode[], bySlug: Record<string, ArchNode>): void => {
	for (const n of all) {
		for (const child of n.children) {
			if (!child.nodeSlug) continue;
			const target = bySlug[child.nodeSlug];
			if (!target) throw configError.unknownNodeChild({ node: n.slug, child: child.nodeSlug });
			const compiled = compileChild(target.name);
			child.re = compiled.re;
			child.captures = compiled.captures;
			child.name = target.name;
			child.folder = compiled.folder;
			if (!child.entities?.length) child.entities = target.entities ?? [];
		}
	}
};

// A node's `entity:` covers any child that names no entity of its own.
const propagateEntities = (all: ArchNode[]): void => {
	for (const n of all) {
		if (!n.entities?.length) continue;
		for (const c of n.children) {
			if (c.nodeSlug || c.entities?.length) continue;
			c.entities = n.entities;
		}
	}
};

// Copy each node's FIRST variant onto the node for direct access.
const assignPrimary = (all: ArchNode[]): void => {
	for (const n of all) {
		const v0 = n.variants[0];
		n.path = v0.path;
		n.re = v0.re;
		n.prefixRe = v0.re;
		n.prefixNames = v0.names;
		n.literalLen = v0.literalLen;
		n.isFile = v0.isFile;
	}
};

// The entity homes: a node that declares `entity:` IS that code.
const addHome = (
	entityHomes: Record<string, EntityHome[]>,
	entity: string,
	template: string,
	nodeSlug: string | null,
): void => {
	const list = (entityHomes[entity] ??= []);
	if (!list.some((h) => h.template === template)) list.push({ template, node: nodeSlug });
};

const ownHomeTemplate = (v: ArchVariant): string => (v.isFile ? v.path : `${v.path === "." ? "" : `${v.path}/`}**`);

const variantBasePath = (v: ArchVariant, child: ArchChild): string =>
	v.path === "." ? (child.name ?? "") : `${v.path}/${child.name}`;

const childBases = (
	n: ArchNode,
	child: ArchChild,
	bySlug: Record<string, ArchNode>,
): { path: string; node: string | null }[] => {
	if (child.nodeSlug)
		return (bySlug[child.nodeSlug]?.variants ?? []).map((v) => ({ path: v.path, node: child.nodeSlug }));
	return n.variants.map((v) => ({ path: variantBasePath(v, child), node: n.slug }));
};

const addChildHomes = (
	entityHomes: Record<string, EntityHome[]>,
	n: ArchNode,
	child: ArchChild,
	bySlug: Record<string, ArchNode>,
): void => {
	for (const base of childBases(n, child, bySlug)) {
		// A folder child owns everything below it; a file child only itself.
		const template = child.folder ? `${base.path}/**` : base.path;
		for (const entity of child.entities) addHome(entityHomes, entity, template, base.node);
	}
};

const buildEntityHomes = (all: ArchNode[], bySlug: Record<string, ArchNode>): Record<string, EntityHome[]> => {
	const entityHomes: Record<string, EntityHome[]> = {};
	for (const n of all) {
		if (!n.entities?.length) continue;
		for (const v of n.variants)
			for (const entity of n.entities) addHome(entityHomes, entity, ownHomeTemplate(v), n.slug);
	}
	for (const n of all) {
		for (const child of n.children) {
			if (!child.entities?.length) continue;
			addChildHomes(entityHomes, n, child, bySlug);
		}
	}
	return entityHomes;
};

// The literal (fixed) folder-child names a parent declares — the values a
// `{kebab-case}` position is locked to.
const literalClaims = (parent: ArchNode): string[] => {
	const names = new Map<string, boolean>();
	for (const c of parent.children ?? []) {
		if (c.nodeSlug || !c.name || /\{[^}]+\}/.test(c.name)) continue;
		if (!c.folder) continue;
		names.set(c.name, true);
	}
	return [...names.keys()];
};

// The nearest ancestor whose name is a placeholder under a literal parent.
const findFuzzyRoot = (n: ArchNode, bySlug: Record<string, ArchNode>): ArchNode | null => {
	let cur: ArchNode | null = n;
	const seen = new Set<string>();
	while (cur && !seen.has(cur.slug)) {
		seen.add(cur.slug);
		const parent: ArchNode | null = cur.parents[0] ? (bySlug[cur.parents[0]] ?? null) : null;
		if (/\{[^}]+\}/.test(cur.name) && parent && !/\{[^}]+\}/.test(parent.name)) return cur;
		cur = parent;
	}
	return null;
};

// Lock every variant that sits under the fuzzy root to the parent's literal
// child names at the placeholder position.
const applyClaimsToSharers = (all: ArchNode[], fuzzyRoot: ArchNode, index: number, claims: ArchClaim[]): void => {
	for (const n2 of all) {
		const shares = n2.variants.some((v) => v.path === fuzzyRoot.path || v.path.startsWith(`${fuzzyRoot.path}/`));
		if (!shares) continue;
		for (const v of n2.variants) {
			if (!v.names[index]) continue;
			v.claims = [...(v.claims ?? []), ...claims];
		}
	}
};

const applyClaims = (all: ArchNode[], bySlug: Record<string, ArchNode>): void => {
	for (const n of all) {
		const fuzzyRoot = findFuzzyRoot(n, bySlug);
		if (!fuzzyRoot) continue;
		const parent = bySlug[fuzzyRoot.parents[0] ?? ""];
		const values = literalClaims(parent);
		if (!values.length) continue;
		const index = fuzzyRoot.name.split("/").findIndex((seg) => /^\{[^}]+\}$/.test(seg));
		if (index < 0) continue;
		applyClaimsToSharers(
			all,
			fuzzyRoot,
			index,
			values.map((value) => ({ index, value })),
		);
	}
};

const buildTree = (nodes: RawNodes | null | undefined, aliases: Aliases = {}): ArchNodes => {
	const all = listOf(nodes).map(make);
	const bySlug = indexBySlug(all);
	validateParents(all, bySlug);
	resolveVariants(all, bySlug, aliases);
	// A child's alias place is written relative to the node's own path.
	resolveAliasChildren(all, aliases);
	resolveNodeChildren(all, bySlug);
	propagateEntities(all);
	assignPrimary(all);
	const entityHomes = buildEntityHomes(all, bySlug);
	applyClaims(all, bySlug);
	const roots = all.filter((n) => !n.parents[0]);
	return { all, bySlug, roots, entityHomes };
};

export { buildTree, variantsOf };
