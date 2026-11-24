// The public SECTION entry (`@md-code/sections/connections-graph`). The component
// reads the NEAREST `@md` theme (it does not force a zone): a consumer nests its
// own zone `ThemeProvider` (in FA that is the report zone). The pure layout
// model is the sibling `./model` entry.

import { ConnectionsGraph } from "./board/index.js";

export { ConnectionsGraph };
export type { ConnectionsGraphProps } from "./board/index.js";

// The generic public types + the layout helper a consumer may reuse.
export type { GraphNode, GraphEdge, EdgeKind, Box, Point, Link } from "./model/index.js";
export { buildGraph, visibleIds, loopKindsOf } from "./model/index.js";

export default ConnectionsGraph;
