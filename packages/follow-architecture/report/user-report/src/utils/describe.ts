// Turn a nested architecture query (`infer` blocks, rule conditions) into
// short readable lines. The algorithm is shared with the Node-side summarizer
// (`report/user-report/shared/describe.ts`); this side only picks the browser's
// presentation (no keys ignored, `is set` keeps the value it carries).
import { describeQuery as describeQueryImpl } from "@md-code/follow-architecture/report/user-report/shared/describe.js";
import type { FieldValue } from "@md-code/follow-architecture/utils/field.js";

export const describeQuery = (query: FieldValue): string[] => describeQueryImpl(query);
