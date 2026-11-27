"use strict";

import { createRequire } from "node:module";
import { normalizeOptions } from "@md-code/component-uniqueness/config.js";
import { cssTextToStyles, styleObjectToText, mergeProfiles } from "@md-code/component-uniqueness/normalize/style.js";

// Style playgrounds pull in tailwind/scss compilers: load on demand.
const lazyRequire = createRequire(__filename);

const PLAYGROUNDS = {
	tailwind: () => lazyRequire("./tailwind.js"),
	scss: () => lazyRequire("./scss.js"),
	"styled-components": () => lazyRequire("./styled-components.js"),
	styled: () => lazyRequire("./styled-components.js"),
};

const cache = new Map();

const getPlayground = (styleSystem) => {
	const key = String(styleSystem || "tailwind").toLowerCase();
	if (!cache.has(key)) {
		const loader = PLAYGROUNDS[key] || PLAYGROUNDS.tailwind;
		cache.set(key, loader());
	}
	return cache.get(key);
};

const getStyleSystem = (opts) => normalizeOptions(opts).styleSystem;

const normalizeStyles = async (className, styleObj, opts, label) => {
	const pg = getPlayground(getStyleSystem(opts));
	const parts = [];
	if (typeof className === "string" && className.trim()) {
		const tw = await pg.resolveClasses(className.trim().split(/\s+/));
		parts.push(tw);
	}
	if (styleObj && typeof styleObj === "object") {
		parts.push(cssTextToStyles(styleObjectToText(styleObj)));
	}
	if (parts.length === 0) return { css: {}, unresolved: [] };
	const merged = parts.reduce(mergeProfiles, { css: {}, unresolved: [] });
	return { css: merged.css, unresolved: merged.unresolved };
};

const normalizeStylesSync = (className, styleObj, opts, label) => {
	const pg = getPlayground(getStyleSystem(opts));
	const parts = [];
	if (typeof className === "string" && className.trim()) {
		const tw = pg.resolveClassesSync(className.trim().split(/\s+/));
		parts.push(tw);
	}
	if (styleObj && typeof styleObj === "object") {
		parts.push(cssTextToStyles(styleObjectToText(styleObj)));
	}
	if (parts.length === 0) return { css: {}, unresolved: [] };
	const merged = parts.reduce(mergeProfiles, { css: {}, unresolved: [] });
	return { css: merged.css, unresolved: merged.unresolved };
};

const escapeClass = (cls) => cls.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`);

const buildStylesheet = (classes, opts) => {
	const pg = getPlayground(getStyleSystem(opts));
	if (!pg.classStyles) return "";
	const { byClass } = pg.classStyles(classes);
	const rules = [];
	for (const [cls, decls] of Object.entries(byClass)) {
		if (cls.includes(":")) continue;
		const body = Object.entries(decls)
			.map(([prop, values]) => `${prop}:${values[values.length - 1]}`)
			.join(";");
		rules.push(`.${escapeClass(cls)}{${body}}`);
	}
	return rules.join("\n");
};

const whenReady = async (opts) => {
	const pg = getPlayground(getStyleSystem(opts));
	if (pg.ready) await pg.ready;
};

export { normalizeStyles, normalizeStylesSync, getStyleSystem, getPlayground, buildStylesheet, whenReady };
