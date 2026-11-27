"use strict";

// The stage log. Every pipeline stage writes a JSON line here when `--log`
// is on, so a wrong value can be replayed step by step through the stages that
// produced it instead of guessed from the final report.
//
// This is the ONE log state for every staged pipeline in the repo. It lives in
// @md-code/utils because the CLIs kept byte-identical copies of this module;
// the report layer reads the same module rather than keeping a second stream.

import * as fs from "node:fs";
import * as path from "node:path";

type LogState = {
	enabled: boolean;
	stream: fs.WriteStream | null;
	file: string | null;
	dead: boolean;
};

const state: LogState = {
	enabled: false,
	stream: null,
	file: null,
	dead: false,
};

const enabled = (): boolean => state.enabled;

// A single failed write (e.g. a transient `writev` error on Windows) must not
// crash the whole pipeline: reopen the stream once in append mode, then give
// up silently if it fails again.
const openStream = (abs: string, flags: string): void => {
	const stream = fs.createWriteStream(abs, { flags });
	stream.on("error", () => {
		state.stream = null;
		if (state.dead) return;
		state.dead = true;
		try {
			openStream(abs, "a");
		} catch {
			state.enabled = false;
		}
	});
	state.stream = stream;
};

const enable = (file: string): void => {
	if (!file) return;
	const abs = path.resolve(process.cwd(), file);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	if (state.stream) state.stream.end();
	state.file = abs;
	state.dead = false;
	openStream(abs, "w");
	state.enabled = true;
};

const disable = (): void => {
	if (state.stream) state.stream.end();
	state.stream = null;
	state.file = null;
	state.enabled = false;
};

const write = (entry: Record<string, unknown>): void => {
	if (!state.enabled || !state.stream) return;
	state.stream.write(`${JSON.stringify(entry)}\n`);
};

const stage = (name: string, data: Record<string, unknown> = {}): void => {
	write({ ts: Date.now(), stage: name, ...data });
};

const flush = (): void => {
	if (state.stream) state.stream.end();
};

export { enable, disable, enabled, stage, write, flush };
