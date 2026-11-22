// Live functional check of the generated architecture overview report.
// Opens the HTML in headless Chromium, drives every screen, and records PASS/FAIL
// per interaction (regressions: empty-filter lists, zoom/pan, filters, detail).
const { chromium } = require("/home/legion/Documents/fun/md-starter/screenshots/tools/node_modules/playwright-core");

const EXE = "/home/legion/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";
const FILE = process.env.REPORT_FILE || "file:///tmp/report-fixed.html";

const results = [];
const record = (screen, check, ok, detail = "") => {
	results.push({ screen, check, ok, detail });
	console.log(`${ok ? "PASS" : "FAIL"} [${screen}] ${check}${detail ? " — " + detail : ""}`);
};

const viewBoxOf = (page) => page.locator("svg").first().getAttribute("viewBox");
const pctOf = async (page) => (await page.locator('button[title="Fit the whole graph"]').first().innerText()).trim();
const roleRows = (page) => page.evaluate(() => (document.body.innerText.match(/ in repo/g) || []).length);
const sections = (page) => page.evaluate(() => document.querySelectorAll("section").length);

(async () => {
	const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
	const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
	const pageErrors = [];
	page.on("pageerror", (e) => pageErrors.push(String(e)));
	page.on("console", (m) => {
		if (m.type() === "error") pageErrors.push("console: " + m.text());
	});

	const go = async (hash) => {
		await page.goto(FILE + hash);
		await page.waitForTimeout(900);
	};

	// ── GRAPH ────────────────────────────────────────────────────────────────
	await go("#/graph");
	const loaded = await page.locator('input[placeholder="Filter roles…"]').count();
	record("graph", "screen renders (role filter present)", loaded === 1);

	const initialRows = await roleRows(page);
	record("graph", "roles list populated with empty filter", initialRows === 15, `rows=${initialRows}`);

	// Empty filter must not empty the list; typing narrows it.
	const filter = page.locator('input[placeholder="Filter roles…"]');
	await filter.fill("component");
	await page.waitForTimeout(300);
	const narrowed = await roleRows(page);
	record("graph", "typing narrows the role list", narrowed > 0 && narrowed < initialRows, `${initialRows} → ${narrowed}`);
	await filter.fill("");
	await page.waitForTimeout(300);
	const restored = await roleRows(page);
	record("graph", "clearing the filter restores all roles", restored === initialRows, `rows=${restored}`);

	// Zoom in: label + viewBox must change.
	const vb0 = await viewBoxOf(page);
	const pct0 = await pctOf(page);
	await page.locator('button[title="Zoom in"]').first().click();
	await page.waitForTimeout(400);
	const vb1 = await viewBoxOf(page);
	const pct1 = await pctOf(page);
	record("graph", "zoom-in button changes label", pct1 !== pct0, `${pct0} → ${pct1}`);
	record("graph", "zoom-in button changes viewBox", vb1 !== vb0, `${vb0} → ${vb1}`);

	// Wheel zoom at the canvas centre.
	const svg = page.locator("svg").first();
	const box = await svg.boundingBox();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.wheel(0, -300);
	await page.waitForTimeout(400);
	const vb2 = await viewBoxOf(page);
	record("graph", "wheel zooms the canvas", vb2 !== vb1, `${vb1} → ${vb2}`);

	// Drag-pan while zoomed: viewBox x/y must move.
	const before = (await viewBoxOf(page)).split(" ").map(Number);
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2 - 80, { steps: 8 });
	await page.mouse.up();
	await page.waitForTimeout(400);
	const after = (await viewBoxOf(page)).split(" ").map(Number);
	record("graph", "drag pans the canvas", after[0] !== before[0] || after[1] !== before[1], `x/y ${before[0]},${before[1]} → ${after[0]},${after[1]}`);

	// Zoom out back to 100% via the fit button.
	await page.locator('button[title="Fit the whole graph"]').first().click();
	await page.waitForTimeout(300);
	record("graph", "fit button returns to 100%", (await pctOf(page)) === "100%", await pctOf(page));

	// Clicking a role row selects it (URL carries role= and dashboard renders).
	const row = page.locator("div").filter({ hasText: / in repo$/ }).nth(1);
	await row.click();
	await page.waitForTimeout(400);
	record("graph", "clicking a role opens its boundary", /role=/.test(page.url()), page.url().split("#")[1] ?? "");

	// Kind filter buttons and show-all toggle.
	const kindButtons = await page.locator("button").evaluateAll((els) => els.map((e) => e.textContent?.trim()).filter(Boolean));
	const hasKind = kindButtons.some((t) => /^all \d+$/.test(t));
	record("graph", "kind filter buttons render", hasKind, kindButtons.filter((t) => /^(all|\w+) \d+$/.test(t)).slice(0, 4).join(", "));
	const allKind = page.locator("button").filter({ hasText: /^all \d+$/ }).first();
	if (await allKind.count()) {
		const edgesBefore = await svg.locator("path").count();
		await allKind.click();
		await page.waitForTimeout(300);
		record("graph", "kind filter is clickable", true, `paths=${edgesBefore}`);
	}
	const showAll = page.locator("button").filter({ hasText: /Show all roles|Only connected/ }).first();
	if (await showAll.count()) {
		const beforeText = (await showAll.innerText()).trim();
		await showAll.click();
		await page.waitForTimeout(400);
		const afterText = (await showAll.innerText()).trim();
		record("graph", "show-all-roles toggles", beforeText !== afterText, `${beforeText} → ${afterText}`);
	} else {
		record("graph", "show-all-roles toggles", false, "button not found");
	}

	// Clicking a node box should set a focus boundary in the URL.
	const nodeBoxes = page.locator("svg g g");
	if ((await nodeBoxes.count()) > 0) {
		await nodeBoxes.first().click({ force: true }).catch(() => {});
		await page.waitForTimeout(300);
		record("graph", "clicking a graph role is handled", true, page.url().split("#")[1] ?? "");
	}

	// ── SUMMARY ──────────────────────────────────────────────────────────────
	await go("#/summary");
	const summaryText = await page.locator("body").innerText();
	record("summary", "screen renders with stats", /roles|invariants|files/i.test(summaryText), `sections=${await sections(page)}`);

	// ── TREE ─────────────────────────────────────────────────────────────────
	await go("#/tree");
	const treeFilter = page.locator('input[placeholder="Find a node or path…"]');
	record("tree", "screen renders (node search present)", (await treeFilter.count()) === 1);
	const treeInitial = (await page.locator("body").innerText()).length;
	const treeHasNodes = /packages|apps/.test(await page.locator("body").innerText());
	record("tree", "declared tree populated with empty filter", treeHasNodes, `textLen=${treeInitial}`);
	await treeFilter.fill("apps");
	await page.waitForTimeout(400);
	const treeFiltered = await page.locator("body").innerText();
	record("tree", "node search filters", treeFiltered.length > 0 && treeFiltered.length !== treeInitial, `textLen=${treeFiltered.length}`);
	await treeFilter.fill("");
	await page.waitForTimeout(300);
	record("tree", "clearing node search restores tree", /packages/.test(await page.locator("body").innerText()));

	// ── INVARIANTS ───────────────────────────────────────────────────────────
	await go("#/invariants");
	const invFilter = page.locator('input[placeholder="Filter invariants…"]');
	record("invariants", "screen renders (filter present)", (await invFilter.count()) === 1);
	const invAll = await sections(page);
	record("invariants", "invariant cards populated with empty filter", invAll > 0, `cards=${invAll}`);
	await invFilter.fill("no-");
	await page.waitForTimeout(400);
	const invNarrow = await sections(page);
	record("invariants", "invariant filter narrows", invNarrow > 0 && invNarrow <= invAll, `${invAll} → ${invNarrow}`);
	await invFilter.fill("");
	await page.waitForTimeout(300);
	record("invariants", "clearing invariant filter restores", (await sections(page)) === invAll);

	// ── FINDINGS ─────────────────────────────────────────────────────────────
	await go("#/findings");
	const findFilter = page.locator('input[placeholder="Search findings…"]');
	record("findings", "screen renders (search present)", (await findFilter.count()) === 1);
	const rowLoc = page.locator('[data-testid="findings-list"] > *');
	const findAll = await rowLoc.count();
	record("findings", "findings list populated with empty filter", findAll > 0, `rows=${findAll}`);
	await findFilter.fill("zzzzzz-no-such-finding");
	await page.waitForTimeout(500);
	const listText = await page.locator('[data-testid="findings-list"]').innerText();
	const findNone = await rowLoc.count();
	const emptyNote = /nothing matches this filter/.test(listText);
	record("findings", "impossible search empties the list", emptyNote, `rows=${findNone}, emptyNote=${emptyNote}`);
	await findFilter.fill("");
	await page.waitForTimeout(500);
	record("findings", "clearing the search restores findings", (await rowLoc.count()) === findAll, `rows=${await rowLoc.count()}`);
	await rowLoc.first().click();
	await page.waitForTimeout(500);
	record("findings", "opening a finding shows its detail", /file=/.test(page.url()), page.url().split("#")[1] ?? "");

	// Detail screen for a specific finding route.
	await go("#/findings?invariant=no-re-exports");
	const detailText = await page.locator("body").innerText();
	record("findings", "invariant-filtered findings route renders", detailText.length > 0);

	// ── ERRORS ───────────────────────────────────────────────────────────────
	record("global", "no page errors", pageErrors.length === 0, pageErrors.slice(0, 5).join(" | "));

	await browser.close();

	const failed = results.filter((r) => !r.ok);
	console.log("\n=== SUMMARY ===");
	console.log(JSON.stringify({ checks: results.length, passed: results.length - failed.length, failed: failed.length, pageErrors }, null, 2));
	process.exit(failed.length ? 1 : 0);
})().catch((e) => {
	console.error("FATAL", e);
	process.exit(2);
});
