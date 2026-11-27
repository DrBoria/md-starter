"use strict";

// ONE PLACE THAT PICKS THE SOURCE OF `references` AND PREPARES IT. The mode is a
// run's (`--usage`, the rule's `usage`); the occurrence index has to be read from
// the repo's text before any answer is asked, and reading it twice for the same
// repo is wasted work — the CLI picks the mode and the scan asks again.

import { primeUsageIndex } from "./usage-index";
import { setUsageMode, usageMode, usageModeOf } from "./usage-mode";

let primedFor: string | null = null;
let primedCount = 0;

const prepareUsage = (raw: string | undefined, root: string, files: readonly string[]): void => {
	setUsageMode(usageModeOf(raw));
	if (usageMode() !== "index") return;
	if (primedFor === root && primedCount === files.length) return;
	primeUsageIndex(root, files);
	primedFor = root;
	primedCount = files.length;
};

export { prepareUsage };
