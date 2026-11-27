import { distinctFlat } from "@md-code/follow-architecture/utils/distinct.js";
import { countBy } from "@md-code/follow-architecture/utils/count.js";
import type { AccessEdge } from "@md-code/follow-architecture/entities/overview/graph.js";

// Kind helpers shared by the screens. An edge carries its action kinds as
// `kinds` (with a single legacy `kind` fallback); both the Entities screen and
// the Declared-architecture screen need the distinct kinds, their counts, and
// the edges filtered by one kind — the same three readings, written once.

const kindsOfEdge = (edge: AccessEdge): string[] => edge.kinds ?? [edge.kind];

// The distinct action kinds across a set of edges, in first-seen order.
export const edgeKinds = (edges: readonly AccessEdge[]): string[] => distinctFlat(edges, kindsOfEdge);

// How many edges each kind appears on. `countBy` answers {key,count} rows, so
// they are turned into [key,count] pairs before the Map reads them — feeding
// the rows straight in would key every entry by `undefined` and read 0.
export const edgeKindCounts = (edges: readonly AccessEdge[]): Map<string, number> => {
	const pairs = edges.flatMap((e) => kindsOfEdge(e).map((k) => ({ k })));
	const counts = new Map<string, number>();
	for (const row of countBy(pairs, (p) => p.k)) counts.set(row.key, row.count);
	return counts;
};

// The edges limited to one kind; `"all"` keeps every edge.
export const edgesOfKind = <E extends AccessEdge>(edges: readonly E[], kind: string): E[] =>
	kind === "all" ? [...edges] : edges.filter((e) => kindsOfEdge(e).includes(kind));
