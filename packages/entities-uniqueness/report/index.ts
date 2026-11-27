"use strict";

// The report folder's public surface. `require("./report")` and the published
// `./report` subpath both resolve here, so the folder exposes ONE barrel named
// `index` instead of a root-level `report.ts` shim beside it. The extra teardown
// exports are the ones the old shim carried for its consumers.
export * from "./cli-report";
export { TIER_ORDER } from "@md-code/entities-uniqueness/constants.js";
export { TIER_LABEL } from "./errorTypes/vocabulary/labels";
