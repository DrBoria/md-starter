"use strict";

// THE finding contract — the ONE description of what a check produces and what
// the producer callback looks like. Every checker (`nodes`, `rules`, the
// pipeline) appends to the same list through the same callback; the report
// reads the bags. A finding is an opaque bag of plain data — this module only
// names its shape, never its wording.

import type { FieldValue } from "@md-code/follow-architecture/utils/field.js";
import type { Span } from "@md-code/follow-architecture/utils/span.js";
import type { ReportObject } from "./architecture";

// A finding is an opaque bag the report reads — a checker only builds it.
type Finding = Record<string, FieldValue>;

// What a checker states about one finding: its report (a sentence or a spec),
// the line it sits on, optional evidence, and an optional dedupe key. The legacy
// flat spelling (`message`/`fix`/`entity` directly on the item) still reads, so a
// producer that has not migrated to `report` keeps working.
type FindingItem = {
	key?: string | null;
	report?: string | ReportObject | null;
	line?: number;
	data?: FieldValue;
	message?: string | null;
	fix?: string | null;
	entity?: string | null;
};

// The 5-position producer, declared as a tuple-rest so the arity is preserved
// while the parameter-count rule governs ONE parameter.
type FindingFrom = (
	...args: [item: FindingItem, rule: string, node: string, key: string, vars: Record<string, FieldValue>]
) => Finding;

// The span a finding names inside a value — the exact text the browser
// highlights (a malformed math call, an offending token). It is the ONE range
// shape plus what the browser draws: the text it marks and `kind`, why.
type FindingHighlight = Span & { text: string; kind: string };

export type { Finding, FindingItem, FindingFrom, FindingHighlight };
