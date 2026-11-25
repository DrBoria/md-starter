// BENCH HARNESS — shared orchestration for the four package `scripts/bench.mjs`.
//
// Each package's bench calls `orchestrate({ pkg, benchFile, args })` in the
// parent process and, when spawned with `--worker`, runs its own `scan()` in a
// CHILD process so the peak-RSS reading is the scan's own — not the corpus
// generator's and not the harness's.
//
// A worker prints ONE JSON line: { wallMs, peakRssMB, saveMs, findings }.
// The orchestrator records it under `reports/bench/<pkg>-<phase>.json` and, when
// a `before` file exists and the phase is `after`, prints a before/after table.

import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

// `--phase before|after`, `--sizes 200,800,2000`, `--corpus <dir>`,
// `--size <n>`, `--worker`. Everything after `--` is left alone.
export const parseBenchArgs = (argv) => {
	const out = { phase: "before", sizes: [200, 800], worker: false, corpus: null, size: null };
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--worker") out.worker = true;
		else if (a === "--phase") out.phase = argv[++i];
		else if (a === "--sizes") out.sizes = argv[++i].split(",").map((s) => Number.parseInt(s, 10)).filter((n) => Number.isFinite(n) && n > 0);
		else if (a === "--corpus") out.corpus = argv[++i];
		else if (a === "--size") out.size = Number.parseInt(argv[++i], 10);
	}
	return out;
};

// Run `fn` and report its wall time and the process's peak RSS so far (V8 keeps
// the high-water mark for the whole process, which is exactly "peak RSS of this
// scan" in a dedicated worker).
export const measureScan = async (fn) => {
	const started = process.hrtime.bigint();
	const findings = await fn();
	const wallMs = Number(process.hrtime.bigint() - started) / 1e6;
	const peakRssMB = Math.round(process.resourceUsage().maxRSS / 1024);
	return { wallMs: Math.round(wallMs), peakRssMB, findings };
};

// Repeat a small operation and report the MEDIAN wall time in ms. Used for the
// "per-save" metric (one changed file on a warm catalog).
export const medianOf = async (times, fn) => {
	const samples = [];
	for (let i = 0; i < times; i += 1) {
		const started = process.hrtime.bigint();
		await fn();
		samples.push(Number(process.hrtime.bigint() - started) / 1e6);
	}
	samples.sort((a, b) => a - b);
	return Math.round(samples[Math.floor(samples.length / 2)] * 10) / 10;
};

const pkgRoot = (benchFile) => path.resolve(path.dirname(benchFile), "..");

const runWorker = (benchFile, corpus, size) => {
	const res = spawnSync(process.execPath, [benchFile, "--worker", "--corpus", corpus, "--size", String(size)], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
		env: { ...process.env, NODE_OPTIONS: "" },
	});
	if (res.status !== 0) {
		throw new Error(`bench worker failed (${res.status}):\n${res.stderr || res.stdout}`);
	}
	const line = String(res.stdout)
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.startsWith("{"))
		.pop();
	if (!line) throw new Error(`bench worker printed no result line:\n${res.stdout}\n${res.stderr}`);
	return JSON.parse(line);
};

const readJson = (file) => {
	try {
		return JSON.parse(fs.readFileSync(file, "utf8"));
	} catch {
		return null;
	}
};

const fmt = (n, suffix = "") => (n === null || n === undefined ? "—" : `${n}${suffix}`);

// Run every size in a fresh worker, write `<pkg>-<phase>.json`, and print a
// before/after table when both phases exist.
export const orchestrate = ({ pkg, benchFile, args }) => {
	const root = pkgRoot(benchFile);
	const benchDir = path.join(root, "reports", "bench");
	fs.mkdirSync(benchDir, { recursive: true });
	const rows = [];
	for (const size of args.sizes) {
		const corpus = path.join(benchDir, "corpus", String(size));
		const result = runWorker(benchFile, corpus, size);
		rows.push({ files: size, ...result });
		console.log(`[${pkg}] ${size} files: ${result.wallMs} ms, peak ${result.peakRssMB} MB, save ${fmt(result.saveMs, " ms")}, ${result.findings} findings`);
	}
	const report = { pkg, phase: args.phase, generatedAt: new Date().toISOString(), rows };
	fs.writeFileSync(path.join(benchDir, `${pkg}-${args.phase}.json`), `${JSON.stringify(report, null, 2)}\n`);

	const before = args.phase === "after" ? readJson(path.join(benchDir, `${pkg}-before.json`)) : null;
	if (before) {
		const bySize = new Map(before.rows.map((r) => [r.files, r]));
		console.log(`\n${pkg}: before → after`);
		console.log("| files | wall before | wall after | speedup | RSS before | RSS after | save before | save after |");
		console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
		for (const after of rows) {
			const b = bySize.get(after.files) || {};
			const speedup = b.wallMs && after.wallMs ? `${(b.wallMs / Math.max(after.wallMs, 0.001)).toFixed(1)}×` : "—";
			console.log(`| ${after.files} | ${fmt(b.wallMs, " ms")} | ${fmt(after.wallMs, " ms")} | ${speedup} | ${fmt(b.peakRssMB, " MB")} | ${fmt(after.peakRssMB, " MB")} | ${fmt(b.saveMs, " ms")} | ${fmt(after.saveMs, " ms")} |`);
		}
	}
};

// Print a JSON result line for the parent orchestrator.
export const emitWorkerResult = (result) => {
	process.stdout.write(`${JSON.stringify(result)}\n`);
};
