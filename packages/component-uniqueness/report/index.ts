"use strict";

// The report folder's public surface. `require("./report")` and the published
// `./report` subpath both resolve here, so the folder exposes ONE barrel named
// `index` instead of a root-level `report.ts` shim beside it. `TIER_ORDER` is
// the extra export the old shim carried for its consumers.
export * from "./cli-report";
export { TIER_ORDER } from "@md-code/component-uniqueness/constants.js";
