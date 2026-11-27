"use strict";

// WHICH SOURCE ANSWERS `references`. `checker` asks the type checker through a
// project over the whole repository — exact, and the reason a run needs a
// whole-repo project at all. `index` counts identifier occurrences (`usage-index`)
// — cheap and approximate. The choice is a run's, not a build's: the CLI flag
// `--usage` and the rule option `usage` both land here before any file is read.

type UsageMode = "checker" | "index";

const DEFAULT_USAGE: UsageMode = "checker";

let mode: UsageMode = DEFAULT_USAGE;

// Anything but the exact spelling of `index` keeps the checker: a typo must not
// silently change what a rule is told about the code.
const usageModeOf = (raw: string | undefined): UsageMode => (raw === "index" ? "index" : DEFAULT_USAGE);

const setUsageMode = (next: UsageMode): void => {
	mode = next;
};

const usageMode = (): UsageMode => mode;

export { DEFAULT_USAGE, setUsageMode, usageMode, usageModeOf };
export type { UsageMode };
