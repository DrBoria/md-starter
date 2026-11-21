#!/usr/bin/env node
/**
 * capture.js — visual before/after capture for the md-starter styleguidist.
 *
 * Usage:
 *   node capture.js <baseUrl> <outDir>
 *   node capture.js http://localhost:6061 ../before
 *
 * What it does
 * ------------
 * The styleguide renders every component on one long page. Each component is
 * rooted at `[data-testid="<Name>-container"]` (react-styleguidist example
 * container). Inside a component container, each theme demo is wrapped in a
 * plain div whose first child is an <h1> reading exactly "liquidGlass" or
 * "viking"; that wrapper div is the screenshot target.
 *
 * For every component it writes:
 *   <outDir>/<Component>__<theme>.png   one per theme demo
 *   <outDir>/<Component>__full.png      fallback when no theme demos exist
 * and one aggregated <outDir>/styles.json keyed "<Component>__<theme>" (or
 * "<Component>__full") holding computed styles of up to 200 descendant
 * elements per block — the source of truth for the later diff.
 *
 * Determinism: fixed viewport/DPR, animations paused and transitions disabled
 * via injected CSS (colors/backgrounds/shadows untouched).
 *
 * Robustness: failures are recorded per component and never abort the run.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const VIEWPORT = { width: 1440, height: 900 };
const SCROLL_STEP = 700;
const SCROLL_SETTLE_MS = 120;
const THEME_LABELS = ['liquidGlass', 'viking'];
const STYLE_PROPS = [
  'color',
  'backgroundColor',
  'borderRadius',
  'border',
  'boxShadow',
  'textShadow',
  'backdropFilter',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'padding',
  'margin',
  'width',
  'height',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeName(raw) {
  return String(raw)
    .replace(/-container$/, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'component';
}

/** Scroll the whole document to force react-styleguidist's lazy examples to render. */
async function scrollWholePage(page) {
  await page.evaluate(
    async ({ step, settle }) => {
      const { scrollHeight } = document.body;
      for (let y = 0; y < scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, settle));
      }
      window.scrollTo(0, document.body.scrollHeight);
    },
    { step: SCROLL_STEP, settle: SCROLL_SETTLE_MS },
  );
  await page.waitForTimeout(2500);
}

/** Poll until no component container (ThemeEditor excluded) still shows "Loading...". */
async function waitForExamples(page, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const pending = await page.evaluate(() => {
      const containers = [...document.querySelectorAll('[data-testid$="-container"]')];
      return containers
        .filter((c) => c.getAttribute('data-testid') !== 'ThemeEditor-container')
        .filter((c) => /Loading\.\.\./.test(c.textContent)).length;
    });
    if (pending === 0) return true;
    await sleep(500);
  }
  return false;
}

/**
 * Build the capture plan in-page: ordered component containers, unique names,
 * and the theme labels found inside each.
 */
async function buildPlan(page) {
  return page.evaluate((themeLabels) => {
    const containers = [...document.querySelectorAll('[data-testid$="-container"]')];
    const seen = new Map();
    const plan = [];

    for (const container of containers) {
      const testid = container.getAttribute('data-testid');
      if (testid === 'ThemeEditor-container') continue;

      const base = testid.replace(/-container$/, '');
      const ordinal = (seen.get(base) || 0) + 1;
      seen.set(base, ordinal);

      const themes = [...container.querySelectorAll('h1')]
        .filter((h) => themeLabels.includes(h.textContent.trim()))
        .map((h) => h.textContent.trim());

      plan.push({ testid, base, ordinal, themes });
    }

    // Deterministic unique file-name base: only duplicates get an ordinal suffix.
    const totals = new Map();
    for (const item of plan) totals.set(item.base, (totals.get(item.base) || 0) + 1);

    return plan.map((item) => ({
      ...item,
      name: totals.get(item.base) > 1 ? `${item.base}_${item.ordinal}` : item.base,
    }));
  }, THEME_LABELS);
}

/**
 * Mark the screenshot target(s) for one component with `data-capture-target`
 * attributes, so Playwright locators stay unambiguous. Returns the marked keys.
 */
async function markComponent(page, item) {
  return page.evaluate(
    ({ testid, ordinal, themes, name, themeLabels }) => {
      const containers = [...document.querySelectorAll('[data-testid]')].filter(
        (n) => n.getAttribute('data-testid') === testid,
      );
      const container = containers[ordinal - 1];
      if (!container) return { error: `container not found: ${testid}[${ordinal}]` };

      for (const el of document.querySelectorAll('[data-capture-target]')) {
        el.removeAttribute('data-capture-target');
      }

      const blocks = [...container.querySelectorAll('h1')].filter((h) =>
        themeLabels.includes(h.textContent.trim()),
      );

      if (blocks.length === 0) {
        const key = `${name}__full`;
        container.setAttribute('data-capture-target', key);
        return { keys: [key], fallback: true };
      }

      const used = new Set();
      const keys = [];
      for (const h1 of blocks) {
        const theme = h1.textContent.trim();
        let key = `${name}__${theme}`;
        let n = 2;
        while (used.has(key)) key = `${name}__${theme}_${n++}`;
        used.add(key);
        h1.parentElement.setAttribute('data-capture-target', key);
        keys.push(key);
      }
      return { keys, fallback: false, themeCount: blocks.length };
    },
    { testid: item.testid, ordinal: item.ordinal, themes: item.themes, name: item.name, themeLabels: THEME_LABELS },
  );
}

/** Computed-style fingerprint of up to 200 descendants of the marked element. */
async function collectStyles(page, key) {
  return page.evaluate(
    ({ key, props }) => {
      const root = document.querySelector(`[data-capture-target="${key}"]`);
      if (!root) return { error: 'marker missing' };

      const nodes = [root, ...root.querySelectorAll('*')].slice(0, 200);
      return nodes.map((el) => {
        const cs = getComputedStyle(el);
        const record = {
          tag: el.tagName.toLowerCase(),
          class: (typeof el.className === 'string' ? el.className : '').slice(0, 40),
          text: (el.textContent || '').trim().slice(0, 30),
        };
        for (const prop of props) record[prop] = cs[prop];
        return record;
      });
    },
    { key, props: STYLE_PROPS },
  );
}

async function main() {
  const [baseUrl, outArg] = process.argv.slice(2);
  if (!baseUrl || !outArg) {
    console.error('Usage: node capture.js <baseUrl> <outDir>');
    process.exit(2);
  }
  const outDir = path.resolve(process.cwd(), outArg);
  fs.mkdirSync(outDir, { recursive: true });

  const styles = {};
  const failures = [];
  const fallbacks = [];
  let pngCount = 0;

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);

    console.log(`[capture] opening ${baseUrl}`);
    await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 90000 }).catch((e) => {
      console.warn(`[capture] goto warning: ${e.message}`);
    });
    await page.waitForTimeout(3000);

    // Wait for the styleguide shell to render.
    await page.waitForSelector('[data-testid$="-container"]', { timeout: 60000 });
    console.log('[capture] shell rendered, scrolling to hydrate lazy examples');

    // Force lazy example rendering (twice: page grows as examples mount).
    await scrollWholePage(page);
    await scrollWholePage(page);
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});

    const settled = await waitForExamples(page);
    if (!settled) console.warn('[capture] some examples still report "Loading..."');

    // Deterministic rendering: pause animations, kill transitions & caret blink.
    await page.addStyleTag({
      content:
        '*{animation-play-state:paused !important;transition:none !important;' +
        'caret-color:transparent !important;}',
    });

    // Hide the fixed sidebar only if it overlaps the capture targets.
    const sidebarOverlaps = await page.evaluate(() => {
      const sidebar =
        document.querySelector('[class*="rsg--sidebar"]') || document.querySelector('aside');
      if (!sidebar) return false;
      const sb = sidebar.getBoundingClientRect();
      if (sb.width === 0) return false;
      const blocks = [...document.querySelectorAll('[data-testid$="-container"]')];
      return blocks.some((b) => {
        const box = b.getBoundingClientRect();
        return box.width > 0 && box.left < sb.right && box.right > sb.left;
      });
    });
    if (sidebarOverlaps) {
      await page.addStyleTag({
        content: '[class*="rsg--sidebar"],aside{display:none !important;}',
      });
      console.log('[capture] sidebar overlapped content — hidden for screenshots');
    }

    const plan = await buildPlan(page);
    console.log(`[capture] discovered ${plan.length} component containers`);

    for (let i = 0; i < plan.length; i++) {
      const item = plan[i];
      const label = `${item.name} (${i + 1}/${plan.length})`;
      try {
        const marked = await markComponent(page, item);
        if (!marked || marked.error) throw new Error(marked ? marked.error : 'mark failed');
        if (marked.fallback) {
          fallbacks.push(`${item.name}: no liquidGlass/viking blocks, captured whole container`);
        }

        for (const key of marked.keys) {
          const locator = page.locator(`[data-capture-target="${key}"]`);
          await locator.scrollIntoViewIfNeeded({ timeout: 15000 });
          await sleep(500); // let layout/animations settle

          const file = path.join(outDir, `${key}.png`);
          await locator.screenshot({ path: file, animations: 'disabled' });
          pngCount += 1;

          styles[key] = await collectStyles(page, key);
          console.log(`[capture] ${label} -> ${key}.png`);
        }
      } catch (err) {
        failures.push(`${item.name}: ${err.message}`);
        console.error(`[capture] FAILED ${label}: ${err.message}`);
      }
    }

    const stylesPath = path.join(outDir, 'styles.json');
    fs.writeFileSync(stylesPath, JSON.stringify(styles, null, 2));
    const stylesBytes = fs.statSync(stylesPath).size;

    console.log('\n===== capture summary =====');
    console.log(`baseUrl          : ${baseUrl}`);
    console.log(`outDir           : ${outDir}`);
    console.log(`components       : ${plan.length}`);
    console.log(`with theme blocks: ${plan.filter((p) => p.themes.length > 0).length}`);
    console.log(`fallback (full)  : ${fallbacks.length}`);
    console.log(`png files        : ${pngCount}`);
    console.log(`styles.json      : ${stylesBytes} bytes (${Object.keys(styles).length} keys)`);
    console.log(`failures         : ${failures.length}`);
    for (const f of failures) console.log(`  - ${f}`);
    console.log('===========================\n');
  } finally {
    await browser.close();
  }

  if (failures.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('[capture] fatal:', err);
  process.exit(1);
});
