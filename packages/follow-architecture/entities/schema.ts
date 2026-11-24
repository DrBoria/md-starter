"use strict";

// THE SHAPE OF `architecture.yaml`, as data. Every validator reads its keys from
// here, so a key added to the format is added ONCE — three hand-written lists of
// key names is how a key ends up accepted by one validator and rejected by
// another.
//
// The wordings of the failures live in `report/configErrors.ts`; this file says
// what may appear, AND what each key means. A failure names the available keys
// with their meanings, so a reader can fix the file without a manual.

// One key the format accepts, with the sentence a failure shows for it.
type KeyDoc = { key: string; meaning: string };

const SECTIONS: readonly KeyDoc[] = [
	{ key: "aliases", meaning: "module path aliases handed to the TypeScript compiler" },
	{ key: "entities", meaning: "what code IS: one entry per kind of code the architecture recognises" },
	{ key: "nodes", meaning: "where code lives: the declared folder and file tree" },
	{ key: "rules", meaning: "conditions over facts: one entry per rule to enforce" },
];

const ENTITY_KEYS: readonly KeyDoc[] = [
	{ key: "slug", meaning: "the entity's identifier, named by `where` entries and node declarations" },
	{ key: "name", meaning: "a human-readable name shown in the report" },
	{ key: "infer", meaning: "filters that recognise this kind of code" },
	{ key: "report", meaning: "what to say when code of this entity sits outside its homes" },
	{ key: "actions", meaning: "what may be done with this code, and by whom" },
];

const ACTION_KEYS: readonly KeyDoc[] = [
	{ key: "where", meaning: "who may perform this action: a list of `where` entries" },
	{ key: "except", meaning: "where the allowance stops: a list of `where` entries" },
	{ key: "of", meaning: "the fact class this action is checked against" },
	{ key: "scopeAccess", meaning: "the chain roots that reach this code without an import" },
];

const NODE_KEYS: readonly KeyDoc[] = [
	{ key: "slug", meaning: "the node's identifier, named by `parent` and children" },
	{ key: "name", meaning: "the path segment (or path template) this node matches" },
	{ key: "parent", meaning: "the node this one sits under" },
	{ key: "children", meaning: "the names, patterns and nodes this folder declares" },
	{ key: "report", meaning: "what to say when this node's structure is broken" },
	{ key: "entity", meaning: "which entities this place is a home for" },
	{ key: "required", meaning: "whether the node must exist for its parent to be an instance" },
];

const CHILD_KEYS: readonly KeyDoc[] = [
	{ key: "name", meaning: "the child's name or path pattern" },
	{ key: "node", meaning: "borrow another declared node's own pattern" },
	{ key: "entity", meaning: "which entities this child is a home for" },
	{ key: "required", meaning: "whether this child must be present" },
	{ key: "forbidden", meaning: "whether this child must be absent" },
	{ key: "query", meaning: "a filter over the file's facts that recognises the child" },
	{ key: "report", meaning: "what to say when this child's rule is broken" },
];

const RULE_KEYS: readonly KeyDoc[] = [
	{ key: "id", meaning: "the rule's identifier, used by findings and `dedupeBy`" },
	{ key: "where", meaning: "the code this rule applies to: a list of `where` entries" },
	{ key: "ignore", meaning: "the code this rule does NOT apply to" },
	{ key: "when", meaning: "an extra gate: the rule runs only when this filter matches" },
	{ key: "infer", meaning: "filters that, when matched, are the violation" },
	{ key: "report", meaning: "what to say when the rule is broken" },
	{ key: "dedupeBy", meaning: "the place findings are counted once per (a `where` entry)" },
	{ key: "children", meaning: "nested rules" },
];

const WHERE_KEYS: readonly KeyDoc[] = [
	{ key: "entity", meaning: "code that IS that entity (its file declares it)" },
	{ key: "node", meaning: "any file under that declared node" },
	{ key: "template", meaning: "a path built from the tree" },
	{ key: "filter", meaning: "any filter over the file's facts" },
];

const keysOf = (docs: readonly KeyDoc[]): string[] => docs.map((d) => d.key);

const SCHEMA = Object.freeze({
	// The file itself.
	top: keysOf(SECTIONS),
	// One entity: WHAT the code is.
	entity: keysOf(ENTITY_KEYS),
	// One action of an entity: what may be done with that code, and by whom.
	action: keysOf(ACTION_KEYS),
	// One node: WHERE code lives.
	node: keysOf(NODE_KEYS),
	// One child of a node.
	child: keysOf(CHILD_KEYS),
	// One rule: a condition over facts.
	rule: keysOf(RULE_KEYS),
	// One `where` entry.
	where: keysOf(WHERE_KEYS),
});

export { SCHEMA, SECTIONS, ENTITY_KEYS, ACTION_KEYS, NODE_KEYS, CHILD_KEYS, RULE_KEYS, WHERE_KEYS };
export type { KeyDoc };
