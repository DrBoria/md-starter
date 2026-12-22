"use strict";

// packages/eslint-plugin/report/html/index.ts — the atomic HTML output
// (`SagaOutput.htmlPayload`), part of "interception and classification of Saga failures,
// WAL quick_check, the single CLI (context.report) and the atomic HTML output"
// (§1.2). The report is NOT written to the DB (§1.4, step 6): the HTML is the only way
// to see the run. Domain-blind: the payload is passed by the caller (the product),
// the plugin only serializes it and puts the file down atomically.
//
// ATOMICITY: the content is written to a temporary file next to the destination with
// a `.tmp` extension, and only after the full write is the file `rename`-ed
// into place — a reader never opens half a report, and
// a failure leaves the destination directory clean: neither a `.tmp`-leftover nor half
// a file.

import { closeSync, mkdirSync, openSync, renameSync, rmSync, writeSync } from "node:fs";
import { dirname, resolve } from "node:path";

/** A server-side page renderer: view module specifier and payload -> static HTML markup. */
export type ReportPageRenderer = (viewModule: string, payload: unknown) => string;

/** Optional hooks of one `writeHtmlReport` call. */
export interface WriteHtmlReportOptions {
	readonly render?: ReportPageRenderer;
}

/** The core envelope of the report payload: one entry per product that returned a payload. */
interface ReportProductEntry {
	readonly namespace: string;
	readonly htmlViewModule?: string;
	readonly payload: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** Read the core envelope only; the product payloads inside it are never inspected. */
const productsOf = (payload: unknown): readonly ReportProductEntry[] => {
	if (!isRecord(payload) || !Array.isArray(payload["products"])) return [];
	const entries: ReportProductEntry[] = [];
	for (const item of payload["products"]) {
		if (!isRecord(item)) continue;
		const namespace = item["namespace"];
		if (typeof namespace !== "string") continue;
		const htmlViewModule = typeof item["htmlViewModule"] === "string" ? item["htmlViewModule"] : undefined;
		entries.push({ namespace, htmlViewModule, payload: item["payload"] });
	}

	return entries;
};

const registeredRenderers = new Map<string, ReportPageRenderer>();

/**
 * Register the server-side view renderer of one view module (`null` removes it).
 * Every product registers its own `htmlViewModule`, so a run with several products
 * in one process renders each entry with its own view.
 */
export const registerReportPageRenderer = (
	viewModule: string,
	renderer: ReportPageRenderer | null,
): void => {
	if (renderer === null) {
		registeredRenderers.delete(viewModule);
		return;
	}
	registeredRenderers.set(viewModule, renderer);
};

/**
 * The single server-side rendering seam: the report writer calls it for every product
 * entry that names an `htmlViewModule`; the renderer registered for that module draws
 * the product's own view. With no renderer registered for the module it returns an
 * empty string and the page keeps the JSON payload plus an empty mount point.
 */
export const renderReportPage = (viewModule: string, payload: unknown): Promise<string> | string => {
	const renderer = registeredRenderers.get(viewModule);
	if (renderer === undefined) return "";

	return renderer(viewModule, payload);
};

/** Escape a namespace value before putting it into an HTML attribute. */
const escapeAttribute = (text: string): string =>
	text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One rendered product section: its id attribute and the markup the writer places in the page. */
interface RenderedProductSection {
	readonly namespace: string;
	readonly htmlViewModule: string;
	readonly payloadId: string;
	readonly markup: string;
}

/** The id of the JSON script of one product's rendered markup: the first `<script type="application/json" id="…">`. */
const payloadIdOf = (markup: string): string => {
	const match = /<script\s+type="application\/json"\s+id="([^"]+)"/.exec(markup);

	return match?.[1] ?? "";
};

/**
 * Render every product entry server-side to static markup, keeping the namespace,
 * the view module and the id of the JSON script the markup carries. A product with
 * no `htmlViewModule` or with an empty rendering contributes no section.
 */
const renderProductSections = (
	payload: unknown,
	options: WriteHtmlReportOptions | undefined,
): readonly RenderedProductSection[] => {
	const perCall = options?.render;
	if (perCall === undefined && registeredRenderers.size === 0) return [];
	const sections: RenderedProductSection[] = [];
	for (const product of productsOf(payload)) {
		if (product.htmlViewModule === undefined) continue;
		const rendered =
			perCall !== undefined
				? perCall(product.htmlViewModule, product.payload)
				: renderReportPage(product.htmlViewModule, product.payload);
		if (typeof rendered !== "string") {
			throw new Error(
				"report/html: the report page renderer returned a Promise; the synchronous report writer cannot await it",
			);
		}
		if (rendered === "") continue;
		sections.push({
			namespace: product.namespace,
			htmlViewModule: product.htmlViewModule,
			payloadId: payloadIdOf(rendered),
			markup: `<section data-report-namespace="${escapeAttribute(product.namespace)}">${rendered}</section>`,
		});
	}

	return sections;
};

/**
 * The core envelope (`<script id="md-code-report">`): one reference per product,
 * `{ namespace, htmlViewModule, payloadId }`, never the payload. The payload text
 * is written once, inside the product's own rendered markup; the envelope only
 * points at the id of the JSON script that carries it.
 */
const envelopeOf = (
	payload: unknown,
	sections: readonly RenderedProductSection[],
): { readonly products: readonly { readonly namespace: string; readonly htmlViewModule: string; readonly payloadId: string }[] } => {
	if (sections.length === 0) {
		// No product was rendered (no renderer): fall back to the reference list of
		// the collected entries so a reader still learns which products the run had.
		const products = productsOf(payload).map((product) => ({
			namespace: product.namespace,
			htmlViewModule: product.htmlViewModule ?? "",
			payloadId: "",
		}));

		return { products };
	}

	return {
		products: sections.map((section) => ({
			namespace: section.namespace,
			htmlViewModule: section.htmlViewModule,
			payloadId: section.payloadId,
		})),
	};
};

/** The page head and the root container: one for all reports of the run. */
const htmlHead = (staticMarkup: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>md-code report</title>
</head>
<body>
<div id="report">${staticMarkup}</div>
<script type="application/json" id="md-code-report">`;

/**
 * Serialize `htmlPayload` into `<script type="application/json">` text.
 * `undefined` members are skipped, as in `JSON.stringify`; `null` remains.
 */
const payloadText = (payload: unknown): string => {
	const text = JSON.stringify(payload);

	return text === undefined ? "null" : text;
};

/** Text that is safe to insert into `</script>`, not closing the page prematurely. */
const escapeForScript = (text: string): string => text.replace(/<\/script/gi, "<\\/script");

/**
 * Write the HTML report `payload` to `outPath` atomically: a `.tmp` temporary file
 * next to the destination, then `rename`. Returns the absolute path and size.
 * On a failure the temporary file is removed, the destination
 * directory stays empty, and the exception is re-thrown to the caller (whoever
 * decides how to report it).
 */
export const writeHtmlReport = (
	outPath: string,
	payload: unknown,
	options?: WriteHtmlReportOptions,
): { readonly path: string; readonly bytes: number } => {
	const abs = resolve(outPath);
	mkdirSync(dirname(abs), { recursive: true });
	const tmpPath = `${abs}.${process.pid}.tmp`;
	const sections = renderProductSections(payload, options);
	const staticMarkup = sections.map((section) => section.markup).join("\n");
	const envelope = envelopeOf(payload, sections);
	const body = `${htmlHead(staticMarkup)}\n${escapeForScript(payloadText(envelope))}</script>\n</body>\n</html>\n`;
	const fd = openSync(tmpPath, "w");
	let bytes = 0;
	try {
		// `writeSync` with a string writes the full text in one call; count bytes for the report.
		bytes = writeSync(fd, body, null, "utf8");
		closeSync(fd);
	} catch (error) {
		closeSync(fd);
		rmSync(tmpPath, { force: true });
		throw error;
	}
	renameSync(tmpPath, abs);

	return { path: abs, bytes };
};
