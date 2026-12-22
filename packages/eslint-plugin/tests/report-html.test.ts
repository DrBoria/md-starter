// The core report writer as a black box of the D-task: one product payload is
// written with a server-side renderer that embeds the payload text itself; the
// written document holds that payload text ONCE (inside the product's own markup)
// and the core envelope (`<script id="md-code-report">`) is a reference list — it
// names the payload id, never repeats the payload.

import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { writeHtmlReport } from "@md-code/eslint-plugin/report/html";

/** One product: a namespace, a view module and a payload with a unique token. */
const TOKEN = "PAYLOAD_TOKEN_ZQ7X9";
const payloadOf = () => ({
	products: [
		{
			namespace: "cu",
			htmlViewModule: "cu-view",
			payload: { findings: [{ message: TOKEN }], pairs: [] },
		},
	],
});

/** Render to markup that embeds the payload text inside a JSON script. */
const renderOf = () => (viewModule: string, payload: unknown) =>
	`<div id="view-${viewModule}"><script type="application/json" id="utils-data">${JSON.stringify(
		payload,
	)}</script></div>`;

const writtenDocument = (): string => {
	const dir = mkdtempSync(join(tmpdir(), "md-code-report-html-"));
	const outPath = join(dir, "report.html");
	const { path } = writeHtmlReport(outPath, payloadOf(), { render: renderOf() });

	return readFileSync(path, "utf8");
};

const countOf = (text: string, needle: string): number => {
	let count = 0;
	let from = text.indexOf(needle);
	while (from !== -1) {
		count += 1;
		from = text.indexOf(needle, from + needle.length);
	}

	return count;
};

describe("eslint-plugin report/html writer (D core)", () => {
	it("holds the payload text exactly once in the written document", () => {
		const document = writtenDocument();
		const payloadText = JSON.stringify(payloadOf().products[0].payload);

		// The payload text lies inside the product's own markup and nowhere else.
		expect(document).toContain(payloadText);
		expect(countOf(document, TOKEN), "the payload token lies exactly once").toBe(1);
	});

	it("keeps the core envelope to a reference list, never the payload", () => {
		const document = writtenDocument();

		const marker = '<script type="application/json" id="md-code-report">';
		const start = document.indexOf(marker);
		expect(start, "the envelope script is present").not.toBe(-1);
		if (start === -1) return;

		const bodyStart = start + marker.length;
		const end = document.indexOf("</script>", bodyStart);
		const envelopeText = document.slice(bodyStart, end);
		const envelope = JSON.parse(envelopeText) as { readonly products: readonly unknown[] };

		// The envelope names the payload id but carries no payload text.
		expect(envelope.products.length).toBe(1);
		expect(envelopeText).not.toContain(TOKEN);
		expect(JSON.stringify(envelope)).toContain("payloadId");
		expect(JSON.stringify(envelope)).toMatch(/payloadId/);
		const first = envelope.products[0] as { readonly namespace?: string; readonly payloadId?: string };
		expect(first.namespace).toBe("cu");
		expect(typeof first.payloadId).toBe("string");
		expect(first.payloadId).toBe("utils-data");
	});
});
