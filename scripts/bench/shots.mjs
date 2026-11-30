#!/usr/bin/env node
// The screenshots of a stand's overview pages: BENCH-1, stage B0.
//
//   node scripts/bench/shots.mjs <stand>
//
// For every page the ladder asked for (`--pages`) it takes ONE picture, and for each
// of the three uniqueness reports it also opens the FIRST PAIR — the page carries its
// data in `<script type="application/json" id="utils-data">`, so the route
// `#/pair?id=<findingId>` is a link the page itself would have built.
//
// Headless Chrome out of the Playwright cache, one process per picture, no server:
// the pages are self-contained files, so `file://` is the whole protocol.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { MD, outOf, resolveStand } from "./stands.mjs";

const USAGE = "usage: node scripts/bench/shots.mjs <stand>";
// `<cache>/chromium_headless_shell-<build>/…`, and inside it this one binary.
const CHROME_SUBDIR = path.join("chrome-headless-shell-linux64", "chrome-headless-shell");

// The four pages the stand's config asks for. Only the three uniqueness pages carry
// pairs; the architecture page has no `#/pair` route.
const PAGES = [
	{ key: "utils", file: "utils-overview.html", pairs: true },
	{ key: "component", file: "component-overview.html", pairs: true },
	{ key: "entities", file: "entities-overview.html", pairs: true },
	{ key: "fa", file: "fa-overview.html", pairs: false },
];

const argv = process.argv.slice(2);
const word = argv.find((value) => !value.startsWith("--"));
if (!word) {
	console.error(`no stand given\n${USAGE}`);
	process.exit(2);
}

const stand = resolveStand(word)[0];
const pagesDir = path.join(outOf(stand), "pages");
const shotsDir = path.join(outOf(stand), "shots");

if (!fs.existsSync(pagesDir)) {
	console.error(`${path.relative(MD, pagesDir)} is missing — run the ladder with --pages first`);
	process.exit(2);
}

// The browser: the newest `chrome-headless-shell` under the Playwright cache of THIS
// user. The brief names it under `/var/home`; that is the same home as `~` here, so
// both spellings are tried and the first existing binary wins.
const findChrome = () => {
	const caches = [path.join(os.homedir(), ".cache", "ms-playwright"), "/var/home/legion/.cache/ms-playwright"];
	for (const cache of caches) {
		if (!fs.existsSync(cache)) continue;
		const dirs = fs
			.readdirSync(cache)
			.filter((entry) => entry.startsWith("chromium_headless_shell-"))
			.sort()
			.reverse();
		for (const dir of dirs) {
			const binary = path.join(cache, dir, CHROME_SUBDIR);
			if (fs.existsSync(binary)) return binary;
		}
	}

	return null;
};

const CHROME = findChrome();
if (!CHROME) {
	console.error("no chrome-headless-shell under ~/.cache/ms-playwright — nothing to take pictures with");
	process.exit(2);
}

// One picture per Chrome process: `--virtual-time-budget` is the wait, so no sleeps
// and no timing flakiness between machines.
const shoot = (name, url) => {
	const png = path.join(shotsDir, `${name}.png`);
	const started = Date.now();
	const child = spawnSync(
		CHROME,
		[
			"--headless",
			"--disable-gpu",
			"--no-sandbox",
			"--hide-scrollbars",
			"--window-size=1600,1000",
			"--virtual-time-budget=5000",
			`--screenshot=${png}`,
			url,
		],
		{ encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
	);
	const bytes = fs.existsSync(png) ? fs.statSync(png).size : 0;
	const shot = { name, url, rc: child.status, sec: +((Date.now() - started) / 1000).toFixed(1), bytes, png: path.relative(MD, png) };
	console.log(`[${stand.name}] shot ${name}: rc=${shot.rc} ${shot.bytes} B ${shot.sec}s`);

	return shot;
};

// The first pair of a page, read out of the page's own JSON payload.
const firstPairOf = (html) => {
	const payload = html.match(/<script type="application\/json" id="utils-data">([\s\S]*?)<\/script>/);
	if (!payload) return null;
	try {
		const data = JSON.parse(payload[1]);

		return data?.pairs?.[0]?.findingId ?? null;
	} catch {
		return null;
	}
};

fs.mkdirSync(shotsDir, { recursive: true });
const taken = [];
for (const page of PAGES) {
	const file = path.join(pagesDir, page.file);
	if (!fs.existsSync(file)) {
		console.log(`[${stand.name}] page ${page.file}: missing, skipped`);
		continue;
	}
	const url = new URL(`file://${file}`).href;
	taken.push(shoot(`${page.key}-overview`, url));
	if (!page.pairs) continue;
	const pair = firstPairOf(fs.readFileSync(file, "utf8"));
	if (!pair) {
		console.log(`[${stand.name}] page ${page.file}: no pairs[0].findingId, pair shot skipped`);
		continue;
	}
	taken.push(shoot(`${page.key}-pair`, `${url}#/pair?id=${encodeURIComponent(pair)}`));
}

const summary = { stand: stand.name, chrome: CHROME, shots: taken };
fs.writeFileSync(path.join(shotsDir, "shots.json"), JSON.stringify(summary, null, 1));
console.log(`[${stand.name}] ${taken.length} shot(s) in ${path.relative(MD, shotsDir)}`);
if (taken.some((shot) => shot.rc !== 0 || shot.bytes === 0)) process.exit(1);
