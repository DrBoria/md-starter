import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

import { baseTheme } from "@md-code/styles/themes";

// The atom is TSX and the package ships no test runner of its own, so the
// component is loaded through Vite's SSR pipeline. `styled-components` is
// bundled instead of externalised: its CommonJS default export does not
// survive Node's ESM interop when it stays external.
const server = await createServer({
	configFile: false,
	root: new URL("..", import.meta.url).pathname,
	appType: "custom",
	logLevel: "silent",
	server: { middlewareMode: true },
	ssr: { noExternal: ["styled-components"] },
});

const { Loader } = await server.ssrLoadModule("/atoms/Loading/index.tsx");
// The theme context has to be the atom's own `styled-components` instance.
const { ServerStyleSheet, ThemeProvider } = await server.ssrLoadModule("styled-components");

test.after(() => server.close());

// The package's own `test` script runs from the package root, so the art path
// stays a literal: the file is the fidelity oracle for the inline drawing.
const source = readFileSync("atoms/Loading/ouroboros.svg", "utf8");

const SHAPE = /<(path|polygon)[^>]*?(?:d|points)="([^"]+)"/g;

/** Every path `d`/polygon `points` of the source drawing, in document order. */
const sourceShapes = [...source.matchAll(SHAPE)].map(([, tag, data]) => ({ tag, data }));

const renderLoader = (props = {}) => {
	const sheet = new ServerStyleSheet();
	try {
		const markup = renderToStaticMarkup(
			sheet.collectStyles(
				React.createElement(ThemeProvider, { theme: baseTheme }, React.createElement(Loader, props)),
			),
		);
		return { markup, css: sheet.getStyleTags() };
	} finally {
		sheet.seal();
	}
};

test("Loader draws the ouroboros inline, with the geometry of ouroboros.svg", () => {
	const { markup } = renderLoader();

	assert.ok(markup.includes("<svg"), "the spinner is an SVG element");
	assert.ok(!markup.includes("<img"), "the spinner is not an <img> any more");
	assert.ok(!markup.includes("ouroboros.svg"), "no static asset URL is requested");

	assert.equal(sourceShapes.length, 21, "the source drawing has 19 paths and 2 polygons");
	const rendered = new Map();
	for (const [, tag, data] of markup.matchAll(SHAPE)) rendered.set(data, tag);
	for (const { tag, data } of sourceShapes) {
		assert.equal(rendered.get(data), tag, `${tag} geometry is drawn inline`);
	}
	assert.equal(rendered.size, sourceShapes.length, "no extra and no missing shape");
});

test("Loader keeps the viewBox and the role of the image it replaces", () => {
	const { markup } = renderLoader();
	assert.ok(markup.includes('viewBox="0 0 690.76 746.56"'), "same viewBox as ouroboros.svg");
	assert.ok(markup.includes('role="img"'), "exposed as an image");
	assert.ok(markup.includes('aria-label="Loading..."'), "same accessible name as the old alt text");
});

test("Loader keeps the spinner motion and the accent-derived glow", () => {
	const { css } = renderLoader();
	assert.match(css, /animation:[^;]*infinite/, "the spinner still rotates forever");
	assert.match(css, /rotate\(360deg\)/, "the rotation keyframes are unchanged");
	assert.match(css, /drop-shadow\(/, "the glow is still drawn from the accent");
	assert.match(css, /#00f/, "the glow colour is still the theme's highlighted colour");
});

test("Loader size steps still scale the box from the shared icon element", () => {
	const medium = renderLoader().css;
	const large = renderLoader({ $size: "large" }).css;
	assert.match(medium, /\* 1\.5\)/, "medium is one and a half icon elements");
	assert.match(large, /\* 3\)/, "large is three icon elements");
	assert.ok(medium.includes("svg"), "the spinner box targets the inline svg");
});
