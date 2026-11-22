"use strict";

// THE span — one range inside a value's text, `{start, end}`, in absolute
// offsets. A problem's span, a finding's highlight, a variable token: every
// range the engine reports or highlights composes THIS shape instead of
// re-listing the two numbers, so there is one spelling of "a range" and no
// field-by-field copy that can drift.
//
// It lives in `utils/` because it is used by more than one domain (css facts
// and the report's finding contract); a type only one domain reads belongs
// next to its consumer instead.

type Span = { start: number; end: number };

export type { Span };
