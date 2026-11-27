"use strict";

// Small evidence helpers the report's React app reads. The entities engine keeps
// its scoring in the matchers and `tuning.js`; this module only turns a 0..1
// score into the reader's percentage, the same way every surface prints it.

import { percent, shareLabel } from "@md-code/utils/format";
import { ratio } from "@md-code/utils/math";

// A share as a whole percent: 0.8666… → 87.
const percentOf = (value: number): number => Math.round((Number.isFinite(value) ? value : 0) * 100);

// The same share the way a LABEL prints it: a share that is only rounded up
// never reads as a full match.
const labelPercent = (share: number): string => percent(share, { cap: 99.9, decimalsFrom: 99 });

// One fact's caption: the bare word on a full agreement, else `word · 62%`.
const pieceWord = (word: string, matched: number, total: number): string =>
	shareLabel(word, ratio(matched, total), labelPercent);

// A word at a share the caller already computed.
const pctLabel = (word: string, share: number): string => pieceWord(word, share, 1);

export { percentOf, pieceWord, pctLabel };
