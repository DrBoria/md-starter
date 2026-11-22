"use strict";

// The stage log. Every pipeline stage writes a JSON line here when `--log`
// is on, so a wrong verdict can be replayed step by step (normalizer → matcher
// → decision → filter) instead of guessed from the final report.
//
// This is the ONE log state. It lives at the engine root because older readers
// (`require("./logger")` in main.js and in a consumer's script) import it from
// here; the report reads the same module rather than keeping a second stream.

import * as fs from "node:fs";
import * as path from "node:path";

const state = {
	enabled: false,
	stream: null,
	file: null,
};

const enabled = () => state.enabled;

const enable = (file) => {
	if (!file) return;
	const abs = path.resolve(process.cwd(), file);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	if (state.stream) state.stream.end();
	state.stream = fs.createWriteStream(abs, { flags: "w" });
	state.file = abs;
	state.enabled = true;
};

const disable = () => {
	if (state.stream) state.stream.end();
	state.stream = null;
	state.file = null;
	state.enabled = false;
};

const write = (entry) => {
	if (!state.enabled || !state.stream) return;
	state.stream.write(`${JSON.stringify(entry)}\n`);
};

const stage = (name, data) => {
	write({ ts: Date.now(), stage: name, ...data });
};

const flush = () => {
	if (state.stream) state.stream.end();
};

export { enable, disable, enabled, stage, write, flush };
