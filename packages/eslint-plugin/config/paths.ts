"use strict";

// THE ONE ROOT-RELATIVE FOLDER FORM. Every product names the folders it treats
// as canonical (`entitiesFolder`, `utilsFolder`, `componentsFolder`) in its own
// option, and every comparison the pipeline makes — a filter, a layer, a report
// sentence — reads those folders in ONE spelling: posix, no `./`, no trailing
// separator, and relative to the lint root (an absolute folder outside the root
// is made relative to it, so no machine path enters the index or the page).
//
// This file owns that spelling. A product's `config/paths.ts` keeps its own
// separator convention (a trailing `/` for the prefix tests) but takes the
// folder itself from here; there is no second implementation.

import * as path from "node:path";

import { canonicalRoot, relPosix } from "@md-code/utils/fs";

/** One declared folder as a string: a plain path, or an object carrying `path`. */
const namedOf = (folder: unknown): string => {
	if (typeof folder === "string") return folder;
	if (typeof folder === "object" && folder !== null) {
		const nested: unknown = Reflect.get(folder, "path");

		return typeof nested === "string" ? nested : "";
	}

	return "";
};

/** The configured folders, each in the one root-relative form every comparison uses. */
export const rootRelativeFolders = (folders: unknown, root: string): string[] => {
	if (!Array.isArray(folders)) return [];
	const resolved: string[] = [];
	for (const folder of folders) {
		let named = namedOf(folder).trim().split("\\").join("/");
		while (named.startsWith("./")) named = named.replace(/^\.\//, "");
		named = named.replace(/\/+$/, "");
		if (named === "") continue;
		const relative = path.isAbsolute(named) ? relPosix(canonicalRoot(root), canonicalRoot(named)) : named;
		const trimmed = relative.replace(/\/+$/, "");
		if (trimmed !== "") resolved.push(trimmed);
	}

	return resolved;
};
