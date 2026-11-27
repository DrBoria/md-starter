"use strict";

// The per-file pipeline. One entry point the CLI and the ESLint rule both call:
// the file's facts are EXTRACTED as data (`facts-record`), the checks run on
// that data, and the file's syntax is given back afterwards, so a run holds one
// file's tree instead of every file's.

import type { Project } from "ts-morph";
import { createTsProject } from "./entities/ast";
import { extractFileFacts, checkRecord, checkLive, type Parts } from "./facts-record";
import { releaseFile } from "./release-file";
import type { Arch } from "./entities/architecture";
import type { Finding } from "./entities/findings";
import type { SeenStore } from "./utils/seen";

const checkFile = (
	...args: [abs: string, arch: Arch, project: Project, repoFiles: string[], dedupe: SeenStore]
): Finding[] => {
	const [abs, arch, project, repoFiles, dedupe] = args;
	// `FA_CHECKS=live` runs the checks on the facts as they were collected, with no
	// record in between — the reference a parity run compares the record path to.
	const sf = project.getSourceFile(abs);
	let parts: Parts;
	if (process.env.FA_CHECKS === "live") {
		parts = checkLive(abs, { arch, project, repoFiles, dedupe });
	} else {
		// The checker's answers are asked by the record path itself, on this file's
		// syntax: a plain run has no index to store them in and no pass to ask them in.
		parts = checkRecord(extractFileFacts(abs, { arch, project, repoFiles }), { arch, project, repoFiles, dedupe, sf });
	}
	// The file is measured and its findings are plain data: the syntax memoised for
	// it is given back here, so a run holds one file's tree instead of every file's.
	if (sf) releaseFile(sf);

	return [...parts.before, ...parts.nodes, ...parts.after];
};

export { checkFile, createTsProject };
