"use strict";

// THE access-graph edge — one arrow the architecture allows between two
// places. DERIVED from the one producer (`buildAccessGraph`), so the Node
// builder and the browser canvas read the same shape. The payload is plain
// JSON: `byNode` is a record, never a Map.
//
// The folder graph and the entity graph share the edge core; the entity graph's
// boxes are entities (one per entity) rather than folders.

// One arrow. `kind` is the action name the config chose; `kinds` carries the
// merged actions when several share a folder pair. `scope` is how the same code
// may be reached WITHOUT an import. `broken` marks an arrow that IS a finding.
type AccessEdge = {
	kind: string;
	kinds: string[];
	scope: string[];
	from: string;
	to: string;
	fromPath: string;
	toPath: string;
	actor: string;
	actorPath?: string;
	actorEntities?: string[];
	actorEntity: string | null;
	subject: string;
	subjectPath?: string;
	fromEntities?: string[];
	same: boolean;
	via: string;
	target: string;
	broken?: boolean;
	brokenCount?: number;
	option?: boolean;
	// How many places of the scan do this — set on an OBSERVED arrow only.
	count?: number;
	// The first place observed: the fact's own sentence and where it is.
	sample?: ObservedPlace;
	// The config DECLARES this relation: a declared arrow without `count` was
	// never seen, and the canvas draws it muted.
	declared?: boolean;
};

// One place a relation was seen: the file, the line, and the sentence the fact
// itself carries (`reads \`user\` of \`./data\``).
type ObservedPlace = { file: string; line: number; sentence: string };

// One pair of entities a scan OBSERVED doing one thing, aggregated over the
// repository: how many places do it, how many of them the architecture refuses,
// and the first place as the example. One entry per (kind, from, to).
type ObservedEdge = {
	kind: string;
	from: string;
	to: string;
	count: number;
	broken: number;
	sample: ObservedPlace;
};

// A rule that names no folder (a glob or a filter): the edge exists but cannot
// be drawn as a folder→folder arrow.
type Unplaceable = { kind: string; targetEntity: string; who: string };

// An entity named as an actor by a rule that cannot place it: the entity's screen
// answers "who may do it" instead of being empty.
type Mention = { kind: string; targetEntity: string; targetPaths: string[] };

// A finding that crossed a boundary, resolved to the two folders it touches.
type GraphViolation = {
	kind: string;
	from: string;
	to: string;
	entity: string;
	file: string;
	line: number;
	title: string;
};

// One box of the entity graph: an entity, with the places it may be met at.
type EntityNode = {
	slug: string;
	name: string;
	paths: string[];
	places: string[];
	note: string | null;
	fileCount: number;
};

// Per-folder adjacency, keyed by slug (plain JSON, never a Map).
type Adjacency = { in: AccessEdge[]; out: AccessEdge[] };

type AccessGraph = {
	kinds: string[];
	entities: string[];
	edges: AccessEdge[];
	violations: GraphViolation[];
	unplaceable: Unplaceable[];
	mentions: Record<string, Mention[]>;
	byNode: Record<string, Adjacency>;
	entityNodes: EntityNode[];
	entityEdges: AccessEdge[];
	observed: ObservedEdge[];
};

export type {
	AccessEdge,
	ObservedEdge,
	ObservedPlace,
	Unplaceable,
	Mention,
	GraphViolation,
	EntityNode,
	Adjacency,
	AccessGraph,
};
