import path from "node:path";

import { loadArchitecture } from "../../main";
import { collectFiles } from "../../utils/files";
import { DEFAULT_EXTS, DEFAULT_IGNORE_DIRS, DEFAULT_IGNORE_PATHS } from "../../utils/pattern";
import { endRun, openRun } from "../../scan-run";
import { runIndexed } from "../../index-run";

// A workspace with a BUILT index, the way `pnpm index:warm` leaves it.
//
// The rule refuses to check anything until the index can answer for the workspace
// (`indexVerdict`), so a test that is about what the rule DOES — a buffer, a narrowed
// project, a dedupe store — has to start from a warm workspace, exactly as the
// editor does. The warm goes through the same entry point the command line uses and
// over the architecture the rule itself loads: the fingerprint the gate computes is
// then the one the records carry, and a test cannot pass on a coincidence.
const SCOPE = { exts: DEFAULT_EXTS, ignoreDirs: DEFAULT_IGNORE_DIRS, ignoreGlobs: DEFAULT_IGNORE_PATHS };

const warmIndex = (root: string, index: string): void => {
	const arch = loadArchitecture(path.join(root, "architecture.yaml"));
	arch.repoRoot = root;
	const absFiles = collectFiles(root, SCOPE);
	const repoFiles = absFiles.map((abs) => path.relative(root, abs).split(path.sep).join("/"));
	openRun({ repoRoot: root, arch, absFiles });
	runIndexed({ arch, repoFiles, absFiles, scope: SCOPE, option: index, dedupe: new Map() });
	endRun();
};

export { warmIndex, SCOPE };
