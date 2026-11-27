import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const reactPlayground = require("../dist/playgrounds/react.js");
const { normalizeOptions, isIgnored } = require("../dist/config.js");
const whenReady = require("../dist/playgrounds/style.js").whenReady;

const pluginDir = path.resolve(__dirname, "..");
const relPosix = (abs: string) => path.relative(pluginDir, abs).split(path.sep).join("/");

const CANON_ROOTS = ["tests/same-import/lib"];
const APP_ROOTS = ["tests/same-import/app"];

const buildConfig = () =>
	normalizeOptions({
		root: pluginDir,
		componentsFolder: CANON_ROOTS,
		thresholds: { error: 0.4, warn: 0.2 },
	});

describe("usage of the same imported component is not a duplicate", () => {
	it("drops a pair whose roots resolve to the same import, keeps an independent copy", async () => {
		const config = buildConfig();
		await whenReady(config);

		const shouldSkip = (abs: string) => isIgnored(relPosix(abs), [], config.exclude);
		const comp = await main.buildComponentReport(
			{ appRoots: APP_ROOTS, minCluster: 3, verbose: false },
			pluginDir,
			CANON_ROOTS,
			shouldSkip,
			config,
			null,
			[],
		);

		// Two menu entries built from the SAME imported MenuRow (one under an
		// alias) are usages of it — they never reach the report.
		const appNames = new Set(comp.matches.map((m: { app: { name: string } }) => m.app.name));
		expect(appNames.has("DesktopMenuItem")).toBe(false);
		expect(appNames.has("DesktopMenuSubItem")).toBe(false);

		const droppedMenu = comp.dropped.filter(
			(d: { match: { app: { name: string } } }) =>
				d.match.app.name === "DesktopMenuItem" || d.match.app.name === "DesktopMenuSubItem",
		);
		expect(droppedMenu.length).toBeGreaterThanOrEqual(1);
		expect(droppedMenu.every((d: { filter: string }) => d.filter === "drop-same-import")).toBe(true);

		// A genuine copy (no imported root) is still a duplicate.
		const copy = comp.matches.find((m: { app: { name: string } }) => m.app.name === "PanelCopy");
		expect(copy).toBeTruthy();
		expect(copy.canon.name).toBe("PanelCard");
		expect(copy.decision.tier).toBe("error");
	}, 120000);

	it("stamps the resolved import identity on the parsed candidates", () => {
		const menu = reactPlayground.parseComponents(
			path.join(pluginDir, "tests/same-import/app/desktop-menu.tsx"),
			null,
			{},
		);
		const menuPaths = new Set(menu.map((c: { name: string }) => c.name));

		expect(menuPaths.has("DesktopMenuItem")).toBe(true);
		expect(menuPaths.has("DesktopMenuSubItem")).toBe(true);
		for (const c of menu) {
			expect(c.resolvedFrom).toEqual({
				kind: "workspace",
				file: path.resolve(pluginDir, "tests/same-import/shared/menu-row.tsx"),
				name: "MenuRow",
				member: null,
			});
		}

		const plain = reactPlayground.parseComponents(
			path.join(pluginDir, "tests/same-import/app/panel-copy.tsx"),
			null,
			{},
		);
		expect(plain.length).toBeGreaterThan(0);
		for (const c of plain) expect(c.resolvedFrom).toBeNull();
	});

	it("identifies a package import by specifier + export (+ member path)", () => {
		const parsed = reactPlayground.parseComponents(
			path.join(pluginDir, "tests/same-import/units/package-panel.tsx"),
			null,
			{},
		);
		const byName = (name: string) => parsed.find((c: { name: string }) => c.name === name);

		expect(byName("PackagePanel").resolvedFrom).toEqual({
			kind: "package",
			spec: "@mui/material",
			exported: "Box",
			member: null,
		});
		expect(byName("PackageTooltipTrigger").resolvedFrom).toEqual({
			kind: "package",
			spec: "@radix-ui/react-tooltip",
			exported: "Tooltip",
			member: "Trigger",
		});
	});
});
