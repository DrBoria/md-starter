#!/usr/bin/env node
/**
 * capture-reports.js — BEFORE visual baseline for every screen of every tool
 * report plus the code-diff demo.
 *
 * Usage:
 *   node capture-reports.js
 *
 * Output:
 *   ../reports-before/<source>__<screen>.png   full-page screenshots
 *   ../reports-before/manifest.json            every screen/hash/file visited
 *
 * Design
 * ------
 * - Each source is a self-contained file:// HTML report.
 * - Architecture report (fa-arch) is a button-tab SPA: nav buttons are clicked,
 *   the route is read back from location.hash, and the first two findings are
 *   opened (hash-routed detail views).
 * - Uniqueness-style reports (follow-architecture self-scans plus the
 *   utils-, entities- and component-uniqueness reports) are a hash router
 *   (#/summary #/folders #/findings #/groups #/pair?id=…): the base
 *   routes are discovered from the DOM's hash links, then two pair details are
 *   opened by their discovered href.
 * - The code-diff demo exposes fixture buttons; every fixture is captured.
 *
 * Determinism: fixed viewport/DPR, `reducedMotion`, injected CSS pauses
 * animations, disables transitions, kills caret blink and hides scrollbars.
 * Colors are untouched.
 *
 * Robustness: per-source and per-screen try/catch; failures are recorded in the
 * manifest and the run continues. Screens showing an empty/error state are still
 * captured (that IS the BEFORE state) with a note.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const VIEWPORT = { width: 1600, height: 1000 };
const SETTLE_MS = 2000; // after load
const NAV_SETTLE_MS = 900; // after a route/tab change
const OUT_DIR = path.resolve(__dirname, '..', 'reports-before');

const DETERMINISM_CSS =
	'*{animation-play-state:paused !important;transition:none !important;' +
	'caret-color:transparent !important;}' +
	'html{scrollbar-width:none !important;}' +
	'*::-webkit-scrollbar{display:none !important;width:0 !important;height:0 !important;}';

const FUN_ROOT = '/home/legion/Documents/fun';
const MD_STARTER = path.join(FUN_ROOT, 'md-starter');

/** The capture plan. Names are the file-name prefixes. */
const SOURCES = [
	{
		name: 'fa-arch',
		kind: 'fa-arch',
		file: path.join(MD_STARTER, 'reports/architecture-overview-ts.html'),
		fallbackFile: '/tmp/fa-overview.html',
	},
	{
		name: 'fa-entities',
		kind: 'uniq',
		file: path.join(MD_STARTER, 'packages/follow-architecture/reports/entities-overview-after.html'),
	},
	{
		name: 'fa-utils',
		kind: 'uniq',
		file: path.join(MD_STARTER, 'packages/follow-architecture/reports/utils-overview-after.html'),
	},
	{
		name: 'utils-uniq',
		kind: 'uniq',
		file: path.join(FUN_ROOT, 'utils-uniqueness/reports/overview.html'),
	},
	{
		name: 'entities-uniq',
		kind: 'uniq',
		file: path.join(FUN_ROOT, 'entities-uniqueness/reports/overview.html'),
	},
	{
		name: 'component-uniq',
		kind: 'uniq',
		file: path.join(FUN_ROOT, 'component-uniqueness/reports/overview.html'),
	},
	{
		name: 'code-diff-demo',
		kind: 'demo',
		file: path.join(FUN_ROOT, 'code-diff/demo/index.html'),
	},
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sanitize(raw) {
	return (
		String(raw)
			.toLowerCase()
			.replace(/^#?\/?/, '')
			.replace(/[^a-z0-9._-]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'screen'
	);
}

function fileUrl(file) {
	return 'file://' + file;
}

async function loadSource(page, src, manifest) {
	let target = src.file;
	let loaded = false;
	try {
		await page.goto(fileUrl(target), { waitUntil: 'networkidle', timeout: 120000 });
		loaded = true;
	} catch (err) {
		manifest.failures.push(`goto primary failed: ${err.message}`);
	}
	await page.waitForTimeout(SETTLE_MS);

	// A page that loaded but rendered no report shell counts as not loaded.
	const rendered = await page
		.evaluate(() => {
			const bodyLen = document.body ? document.body.innerText.length : 0;
			const hasNav = !!document.querySelector('nav');
			return bodyLen > 200 && hasNav;
		})
		.catch(() => false);

	if ((!loaded || !rendered) && src.fallbackFile) {
		manifest.failures.push('primary did not render; trying fallback file');
		try {
			await page.goto(fileUrl(src.fallbackFile), { waitUntil: 'networkidle', timeout: 120000 });
			await page.waitForTimeout(SETTLE_MS);
			manifest.usedFile = src.fallbackFile;
			manifest.failures.push('fallback rendered');
		} catch (err) {
			manifest.failures.push(`goto fallback failed: ${err.message}`);
		}
	} else {
		manifest.usedFile = target;
	}

	await page.emulateMedia({ reducedMotion: 'reduce' }).catch(() => {});
	await page.addStyleTag({ content: DETERMINISM_CSS }).catch(() => {});
}

async function screenshot(page, name, screenSlug, extras = {}) {
	const file = path.join(OUT_DIR, `${name}__${screenSlug}.png`);
	const entry = { screen: screenSlug, file: path.basename(file), ...extras };
	try {
		await page.screenshot({ path: file, fullPage: true, timeout: 120000 });
	} catch (err) {
		// Very tall pages can exceed the compositor limit: keep a viewport shot.
		entry.note = `fullPage screenshot failed (${err.message}); captured viewport`;
		await page.screenshot({ path: file, fullPage: false, timeout: 60000 });
	}
	return entry;
}

/* ------------------------------------------------------------------ */
/* Architecture report: click nav tabs, read hash, open 2 findings.   */
/* ------------------------------------------------------------------ */
async function captureFaArch(page, src, manifest) {
	const buttons = await page.evaluate(() =>
		[...document.querySelectorAll('nav button')].map((b) => b.textContent.trim()),
	);
	if (buttons.length === 0) throw new Error('no nav buttons found');
	manifest.nav = buttons;

	// 1) Every tab, in the order the nav declares them.
	for (let i = 0; i < buttons.length; i++) {
		const label = buttons[i];
		try {
			await page.evaluate((idx) => {
				const btns = [...document.querySelectorAll('nav button')];
				if (btns[idx]) btns[idx].click();
			}, i);
			await page.waitForTimeout(NAV_SETTLE_MS);
			const hash = await page.evaluate(() => location.hash || '#/summary');
			const slug = sanitize(hash.split('?')[0]);
			const empty = await page.evaluate(() => document.body.innerText.trim().length < 300);
			const entry = await screenshot(page, src.name, slug, {
				route: hash,
				navLabel: label,
				...(empty ? { note: 'screen rendered (near-)empty content' } : {}),
			});
			manifest.screens.push(entry);
		} catch (err) {
			manifest.failures.push(`tab "${label}": ${err.message}`);
		}
	}

	// 2) First two findings — hash-routed detail views with code snippets.
	try {
		await page.evaluate(() => {
			const b = [...document.querySelectorAll('nav button')].find((x) => /Findings/.test(x.textContent));
			if (b) b.click();
		});
		await page.waitForTimeout(NAV_SETTLE_MS);

		for (let i = 0; i < 2; i++) {
			const clicked = await page.evaluate((idx) => {
				const list = [...document.querySelectorAll('main button')].filter((b) =>
					b.textContent.trim().toLowerCase().startsWith('invariant'),
				);
				const target = list[idx];
				if (!target) return false;
				target.scrollIntoView({ block: 'center' });
				target.click();
				return true;
			}, i);
			if (!clicked) {
				manifest.failures.push(`finding detail ${i + 1}: no finding button found`);
				continue;
			}
			await page.waitForTimeout(NAV_SETTLE_MS);
			const hash = await page.evaluate(() => location.hash);
			const entry = await screenshot(page, src.name, `finding-detail-${i + 1}`, {
				route: hash,
				navLabel: `findings[${i}]`,
			});
			manifest.screens.push(entry);
		}
	} catch (err) {
		manifest.failures.push(`finding details: ${err.message}`);
	}
}

/* ------------------------------------------------------------------ */
/* Uniqueness-style report: discover hash routes, then two pair views. */
/* ------------------------------------------------------------------ */
const UNIQ_PREFERRED_ORDER = ['summary', 'groups', 'folders', 'findings'];

async function captureUniq(page, src, manifest) {
	// Discover base routes (hash links without a query) from the DOM.
	const discovered = await page.evaluate(() => {
		const hrefs = [...document.querySelectorAll('a[href^="#/"], a[href*="#/"]')].map(
			(a) => a.getAttribute('href') || '',
		);
		const routes = new Set();
		for (const href of hrefs) {
			const hash = href.slice(href.indexOf('#'));
			if (!hash.startsWith('#/') || hash.includes('?')) continue;
			routes.add(hash.split('?')[0]);
		}
		return [...routes];
	});

	const bases = discovered
		.map((h) => h.replace(/^#\/?/, ''))
		.filter(Boolean);
	const ordered = [
		...UNIQ_PREFERRED_ORDER.filter((b) => bases.includes(b)),
		...bases.filter((b) => !UNIQ_PREFERRED_ORDER.includes(b)).sort(),
	];
	// A report always renders a summary even if no anchor advertises it.
	if (!ordered.includes('summary')) ordered.unshift('summary');
	manifest.nav = ordered.map((b) => `#/${b}`);

	for (const base of ordered) {
		try {
			await page.evaluate((hash) => {
				location.hash = hash;
			}, `#/${base}`);
			await page.waitForTimeout(NAV_SETTLE_MS);
			const hash = await page.evaluate(() => location.hash);
			const empty = await page.evaluate(() => document.body.innerText.trim().length < 300);
			const entry = await screenshot(page, src.name, sanitize(base), {
				route: hash,
				...(empty ? { note: 'screen rendered (near-)empty content' } : {}),
			});
			manifest.screens.push(entry);
		} catch (err) {
			manifest.failures.push(`route #/${base}: ${err.message}`);
		}
	}

	// Open the first two pair detail views from a screen that lists them.
	try {
		await page.evaluate(() => {
			location.hash = '#/findings';
		});
		await page.waitForTimeout(NAV_SETTLE_MS);
		const pairHrefs = await page.evaluate(() => {
			const seen = new Set();
			const out = [];
			for (const a of document.querySelectorAll('a[href*="#/pair?"]')) {
				const href = a.getAttribute('href');
				if (href && !seen.has(href)) {
					seen.add(href);
					out.push(href);
				}
			}
			return out;
		});

		const picks = pairHrefs.slice(0, 2);
		if (picks.length === 0) manifest.failures.push('pair views: no #/pair links found');
		for (let i = 0; i < picks.length; i++) {
			try {
				await page.evaluate((href) => {
					location.hash = href.slice(href.indexOf('#'));
				}, picks[i]);
				await page.waitForTimeout(NAV_SETTLE_MS);
				const hash = await page.evaluate(() => location.hash);
				const entry = await screenshot(page, src.name, `pair-${i + 1}`, { route: hash });
				manifest.screens.push(entry);
			} catch (err) {
				manifest.failures.push(`pair ${i + 1}: ${err.message}`);
			}
		}
	} catch (err) {
		manifest.failures.push(`pair discovery: ${err.message}`);
	}
}

/* ------------------------------------------------------------------ */
/* code-diff demo: capture every fixture preset.                      */
/* ------------------------------------------------------------------ */
async function captureDemo(page, src, manifest) {
	const fixtureButtons = await page.evaluate(() => {
		const known = ['merge', 'git', 'rename', 'many'];
		const found = [...document.querySelectorAll('button')]
			.map((b) => b.textContent.trim())
			.filter((t) => known.includes(t));
		return [...new Set(found)];
	});
	if (fixtureButtons.length === 0) throw new Error('no fixture buttons found');
	manifest.nav = fixtureButtons;

	for (const label of fixtureButtons) {
		try {
			await page.evaluate((text) => {
				const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === text);
				if (b) b.click();
			}, label);
			await page.waitForTimeout(NAV_SETTLE_MS);
			const entry = await screenshot(page, src.name, sanitize(label), {
				fixture: label,
				...(label === 'merge' ? { note: 'default preset' } : {}),
			});
			manifest.screens.push(entry);
		} catch (err) {
			manifest.failures.push(`fixture "${label}": ${err.message}`);
		}
	}
}

/* ------------------------------------------------------------------ */

async function main() {
	fs.mkdirSync(OUT_DIR, { recursive: true });

	const manifest = {
		generatedAt: new Date().toISOString(),
		viewport: VIEWPORT,
		deviceScaleFactor: 1,
		sources: [],
		totals: {},
	};

	const browser = await chromium.launch();
	try {
		const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });

		for (const src of SOURCES) {
			const page = await context.newPage();
			page.setDefaultTimeout(120000);
			const pageErrors = [];
			page.on('pageerror', (e) => pageErrors.push(String(e.message).slice(0, 300)));
			page.on('console', (m) => {
				if (m.type() === 'error') pageErrors.push(`console: ${String(m.text()).slice(0, 200)}`);
			});

			const sourceManifest = {
				name: src.name,
				kind: src.kind,
				file: src.file,
				usedFile: null,
				nav: [],
				screens: [],
				failures: [],
				pageErrors,
			};

			console.log(`\n[capture] ${src.name} <- ${src.file}`);
			try {
				await loadSource(page, src, sourceManifest);
				if (src.kind === 'fa-arch') await captureFaArch(page, src, sourceManifest);
				else if (src.kind === 'uniq') await captureUniq(page, src, sourceManifest);
				else await captureDemo(page, src, sourceManifest);
			} catch (err) {
				sourceManifest.failures.push(`source: ${err.message}`);
				console.error(`[capture] FAILED ${src.name}: ${err.message}`);
			}

			manifest.sources.push(sourceManifest);
			console.log(
				`[capture] ${src.name}: ${sourceManifest.screens.length} screenshots, ` +
					`${sourceManifest.failures.length} failures, ${pageErrors.length} page errors`,
			);
			await page.close();
		}
	} finally {
		await browser.close();
	}

	// Totals + PNG size sanity.
	const allScreens = manifest.sources.flatMap((s) => s.screens);
	let pngCount = 0;
	const smallFiles = [];
	for (const s of allScreens) {
		const p = path.join(OUT_DIR, s.file);
		if (!fs.existsSync(p)) continue;
		pngCount += 1;
		const bytes = fs.statSync(p).size;
		s.bytes = bytes;
		if (bytes <= 5 * 1024) smallFiles.push(`${s.file} (${bytes}B)`);
	}
	manifest.totals = {
		sources: manifest.sources.length,
		screens: allScreens.length,
		pngs: pngCount,
		smallUnder5KB: smallFiles,
		failures: manifest.sources.reduce((n, s) => n + s.failures.length, 0),
		pageErrors: manifest.sources.reduce((n, s) => n + s.pageErrors.length, 0),
	};

	fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

	console.log('\n===== capture-reports summary =====');
	console.log(`outDir  : ${OUT_DIR}`);
	for (const s of manifest.sources) {
		console.log(
			`${s.name.padEnd(18)} screens=${String(s.screens.length).padStart(2)} ` +
				`pngs=${String(s.screens.filter((x) => x.bytes).length).padStart(2)} ` +
				`failures=${s.failures.length} pageErrors=${s.pageErrors.length}`,
		);
		for (const f of s.failures) console.log(`    - ${f}`);
	}
	console.log(`TOTAL pngs: ${pngCount}`);
	if (smallFiles.length) console.log(`SMALL (<5KB): ${smallFiles.join(', ')}`);
	console.log('===================================\n');
}

main().catch((err) => {
	console.error('[capture-reports] fatal:', err);
	process.exit(1);
});
