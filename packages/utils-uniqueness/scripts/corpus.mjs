// SYNTHETIC CORPUS GENERATOR — shared by the four `scripts/bench.mjs` harnesses.
//
// Emits a deterministic mixed TypeScript corpus of N files: every file carries
// utility functions, object-literal configs, interfaces/classes and a React
// component, with a controlled amount of copy-paste so each matcher has real
// work to do (and finds real duplicates). The generator is pure (seeded PRNG,
// no clock) so a BEFORE run and an AFTER run scan byte-identical sources.
//
// Usage (from a package directory):
//   node scripts/bench.mjs --phase before --sizes 200,800
// The corpus lives under `<pkg>/reports/bench/corpus/<n>/` and is reused.

import * as fs from "node:fs";
import * as path from "node:path";

// mulberry32 — tiny deterministic PRNG, one seed per file.
const prng = (seed) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];

// A body with a real shape: declarations, a branch, a loop, calls. The SAME
// string is reused across every `duplicateEvery`-th file so the matchers see
// genuine copies.
const utilBody = (i) => `export function compute${i}(input: number, scale: number): number {
	let total = input * scale;
	const capped = total > 100 ? 100 : total;
	if (capped % 2 === 0) {
		total += capped;
	} else {
		total -= capped;
	}
	for (let step = 0; step < 3; step += 1) {
		total += step * scale;
	}
	return Math.round(total);
}`;

const dupUtil = `export function normalizeValue(raw: string): string {
	const trimmed = raw.trim().toLowerCase();
	if (trimmed.length === 0) {
		return "";
	}
	const parts = trimmed.split(" ");
	const joined = parts.filter((p) => p.length > 0).join("-");
	return joined;
}`;

const dupComponent = `export function SharedCard(props: CardProps) {
	return (
		<div className="card-root">
			<header className="card-head">
				<span className="card-title">{props.title}</span>
			</header>
			<section className="card-body">
				<p className="card-text">{props.body}</p>
			</section>
		</div>
	);
}`;

const dupInterface = `export interface CardProps {
	title: string;
	body: string;
	accent: boolean;
	weight: number;
}`;

const fileSource = (i, isDup) => {
	const rand = prng(i + 1);
	const kind = pick(rand, ["a", "b", "c", "d"]);
	return `import React from "react";

${isDup ? dupInterface : `export interface Model${i} {${kind}: string;
	count${i}: number;
	flag${i}: boolean;
	nested${i}: { inner${i}: string; deep${i}: number };
}`}

${isDup ? dupUtil : utilBody(i)}

export class Store${i} {
	private readonly items${i}: string[] = [];

	add(value: string): void {
		this.items${i}.push(value);
	}

	list(): string[] {
		return [...this.items${i}];
	}
}

export const config${i} = {
	name: "config-${i}",
	enabled: ${kind === "a" ? "true" : "false"},
	threshold: ${i % 7},
	sections: {
		first: "alpha",
		second: "beta",
	},
};

export function Widget${i}(props: { label: string }) {
	return (
		<div className="widget-root-${i}">
			<span className="widget-label">{props.label}</span>
			<button type="button" className="widget-btn-${i}" onClick={() => props.label.length}>
				go
			</button>
		</div>
	);
}

${isDup ? dupComponent : `export function Panel${i}(props: Model${i}) {
	return (
		<section className="panel-${i}">
			<h2 className="panel-title">{props.count${i}}</h2>
			<ul className="panel-list">
				<li className="panel-item">{props.flag${i} ? "yes" : "no"}</li>
			</ul>
		</section>
	);
}`}
`;
};

const marker = `{ "name": "bench-corpus", "private": true, "version": "0.0.0" }`;

// Does this corpus size already exist on disk?
const corpusReady = (dir, n) => {
	try {
		return fs.readdirSync(dir).filter((f) => f.endsWith(".tsx")).length === n;
	} catch {
		return false;
	}
};

// Create (or reuse) a corpus of `n` files under `<benchRoot>/corpus/<n>/`.
export const ensureCorpus = (benchRoot, n) => {
	const dir = path.join(benchRoot, "corpus", String(n));
	if (corpusReady(dir, n)) return dir;
	fs.rmSync(dir, { recursive: true, force: true });
	const src = path.join(dir, "src", "gen");
	fs.mkdirSync(src, { recursive: true });
	fs.writeFileSync(path.join(dir, "package.json"), marker);
	fs.writeFileSync(path.join(dir, "tsconfig.json"), `{ "compilerOptions": { "jsx": "react-jsx", "target": "ES2022", "module": "CommonJS", "strict": false, "skipLibCheck": true } }`);
	const every = Math.max(4, Math.round(Math.sqrt(n)));
	for (let i = 0; i < n; i += 1) {
		fs.writeFileSync(path.join(src, `f${i}.tsx`), fileSource(i, i % every === 0));
	}
	return dir;
};

// The absolute paths of a corpus's generated files.
export const corpusFiles = (dir) => {
	const src = path.join(dir, "src", "gen");
	return fs.readdirSync(src).filter((f) => f.endsWith(".tsx") || f.endsWith(".ts")).sort().map((f) => path.join(src, f));
};
