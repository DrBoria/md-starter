import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { severityOf, KIND } = require("../dist/constants.js");

// copied part is an ERROR; similar / missing / raw HTML are WARNINGS.
const SEVERITY_OF = { error: 2, warn: 1, off: 0 } as const;

describe("severityOf — component kinds → ESLint severity", () => {
	it("duplicate and part are errors, the recommendations are warnings", () => {
		expect(SEVERITY_OF[severityOf(KIND.Duplicate) as keyof typeof SEVERITY_OF]).toBe(2);
		expect(SEVERITY_OF[severityOf(KIND.Part) as keyof typeof SEVERITY_OF]).toBe(2);
		expect(SEVERITY_OF[severityOf(KIND.Similar) as keyof typeof SEVERITY_OF]).toBe(1);
		expect(SEVERITY_OF[severityOf(KIND.Missing) as keyof typeof SEVERITY_OF]).toBe(1);
		expect(SEVERITY_OF[severityOf(KIND.RawHtml) as keyof typeof SEVERITY_OF]).toBe(1);
	});
});
