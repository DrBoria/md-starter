import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { severityOf, KIND } = require("../dist/constants.js");

// The owner's severity map, unit-tested on the exported table. extract is an
// ERROR severity even though its tier keeps the name "extract".
const SEVERITY_OF = { error: 2, warn: 1, off: 0 } as const;

describe("severityOf — entity kinds → ESLint severity", () => {
	it("duplicate and extract are errors, similar is a warning", () => {
		expect(SEVERITY_OF[severityOf(KIND.Duplicate) as keyof typeof SEVERITY_OF]).toBe(2);
		expect(SEVERITY_OF[severityOf(KIND.Extract) as keyof typeof SEVERITY_OF]).toBe(2);
		expect(SEVERITY_OF[severityOf(KIND.Similar) as keyof typeof SEVERITY_OF]).toBe(1);
	});
});
