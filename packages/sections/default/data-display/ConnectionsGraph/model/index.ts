/**
 * connections-graph · public MODEL API.
 *
 * The pure layout helpers (no React, no DOM, no colour) plus the generic data
 * types. The React section lives one folder up (`./index.tsx`).
 *
 * A consumer adds a new language, project, rule or dataset by constructing more
 * `GraphNode`/`GraphEdge`/`EdgeKind` values and passing them to the section —
 * there is NOTHING to edit here. The algorithm reads only `id`/`label`/
 * `detail`/`badge`/`count`/`lines`/`from`/`to`/`kind`/`kinds`/`via`; it knows no
 * application vocabulary.
 */

export { buildGraph, visibleIds, type Graph } from "./graph.js";
export { computeDepths } from "./layout/columns.js";
export { edgeLines, pillSize } from "./layout/edge-lines.js";
export { COL, LINE, NAME_LINES, budgetOf, textFlow, titleLines, wrapText, type TextFlow } from "./layout/text-flow.js";
export { loopKindsOf, type Loop } from "./loops.js";
export type { GraphNode, GraphEdge, EdgeKind, Box, Point, Link } from "./layout/types.js";
export type { BoxTone } from "./layout/types.js";
