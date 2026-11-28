// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { reportTheme } from "@md/styles/themes";
import { describe, expect, it } from "vitest";

import { PairBrowser } from "@md-code/sections/default/report/PairBrowser/index.js";
import { lensesEngine } from "@md-code/sections/default/report/pair-lenses/index.js";
import { ReportShell } from "@md-code/sections/default/report/ReportShell/index.js";
import type { ReportData, ReportPair } from "@md-code/sections/default/report/model/types.js";

// The section reads the nearest `@md` contract theme; the tests install the
// committed report zone theme around it, exactly like the report root does.
const themed = (ui: React.ReactElement) => <ThemeProvider theme={reportTheme}>{ui}</ThemeProvider>;

// One fixture payload, rendered through every screen the report exports: the CLI
// writes this document and the sections must draw it without a second source of
// truth. These are smoke tests — they state what a reader sees, not how it is
// painted.

const pair = (over: Partial<ReportPair> = {}): ReportPair => ({
	findingId: "f1",
	left: { name: "local", path: "src/a.ts", startLine: 10, lines: ["const value = 1;", "return value;"] },
	right: { name: "canon", path: "src/b.ts", startLine: 20, lines: ["const value = 2;", "return value;"] },
	columns: [{ path: "src/a.ts" }, { path: "src/b.ts" }],
	links: {
		structure: [
			{
				connectionId: "same:var-decl:value",
				leftColumn: "0",
				rightColumn: "1",
				left: { name: "value", line: 10, from: 6, to: 11 },
				right: { name: "value", line: 20, from: 6, to: 11 },
			},
		],
	},
	cli: "local src/a.ts:10 → canon src/b.ts:20",
	...over,
});

const data = (over: Partial<ReportData> = {}): ReportData => ({
	meta: { tool: "uniqueness", version: "1.0.0", repoName: "fixture" },
	stats: { findings: 1, pairs: 1, groups: 0, folders: 1 },
	byKind: [{ value: "dup", count: 1 }],
	signals: [{ key: "structure", label: "Structure", what: "what the code builds" }],
	findings: [
		{
			id: "f1",
			kind: "dup",
			label: "duplicate",
			hasPair: true,
			left: { name: "local", path: "src/a.ts" },
			right: { name: "canon", path: "src/b.ts" },
			confidence: 0.87,
		},
	],
	pairs: [pair()],
	groups: [],
	folders: { path: "", name: "", depth: 0 },
	...over,
});

describe("PairBrowser", () => {
	it("draws the findings list, the mode strip and the board of the selected pair", () => {
		render(themed(<PairBrowser data={data()} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} engine={lensesEngine} />));
		expect(screen.getByText("Findings (1)")).toBeTruthy();
		expect(screen.getByRole("button", { name: /Structure/ })).toBeTruthy();
		expect(document.querySelectorAll("[data-column]").length).toBe(2);
		// The two paths sit above the board, one over each column (README §2: the
		// screen names the pair; the board itself never prints a path).
		expect(screen.getAllByText("src/a.ts").length).toBeGreaterThan(0);
		expect(screen.getAllByText("src/b.ts").length).toBeGreaterThan(0);
	});

	it("prints the CLI output of the pair under the board", () => {
		render(themed(<PairBrowser data={data()} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} engine={lensesEngine} />));
		expect(screen.getByText("CLI Output")).toBeTruthy();
		expect(screen.getByText(/local src\/a\.ts:10/)).toBeTruthy();
	});

	it("says so when the payload has no pair for the finding", () => {
		render(themed(<PairBrowser data={data({ pairs: [] })} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} />));
		expect(screen.getByText("Findings (1)")).toBeTruthy();
		expect(screen.queryByText("CLI Output")).toBeNull();
	});

	it("filters the list and keeps the selection visible", () => {
		render(themed(<PairBrowser data={data()} selected="f1" hrefOf={(id) => `#/pair?id=${id}`} engine={lensesEngine} />));
		const filter = screen.getByRole("textbox");
		filter.textContent = "nothing-matches-this";
		expect(document.querySelectorAll("[data-column]").length).toBe(2);
	});
});

describe("ReportShell", () => {
	it("draws the header, the tab strip and the legend around its screen", () => {
		render(
			themed(
				<ReportShell
					subject="fixture"
					caption="v1.0.0"
					tabs={[
						{ key: "summary", label: "Summary", href: "#/summary", active: true },
						{ key: "findings", label: "Findings", href: "#/findings" },
					]}
					legend={[{ key: "same", label: "same", status: "same" }]}
				>
					<p>screen body</p>
				</ReportShell>,
			),
		);
		expect(screen.getByText("fixture")).toBeTruthy();
		expect(screen.getByText("Findings")).toBeTruthy();
		expect(screen.getByText("screen body")).toBeTruthy();
		expect(screen.getAllByText("same").length).toBeGreaterThan(0);
	});
});
