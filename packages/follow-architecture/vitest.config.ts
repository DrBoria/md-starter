import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The sources import the package by its own name (`@md-code/follow-architecture/…`)
// so the compiled tree resolves them through `exports`; vite would follow the same
// map into `dist/`. Tests exercise the SOURCES, so the name is mapped back onto the
// source tree here — one module instance per module, no dependency on a prior build.
const here = path.dirname(fileURLToPath(import.meta.url));

const selfReference = {
	name: "self-reference-sources",
	enforce: "pre" as const,
	resolveId(source: string) {
		const prefix = "@md-code/follow-architecture/";
		if (!source.startsWith(prefix)) return null;
		const rel = source.slice(prefix.length);
		if (rel.endsWith(".json")) return null;
		const base = path.resolve(here, rel.replace(/\.jsx?$/, ""));
		for (const suffix of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
			const candidate = base + suffix;
			if (fs.existsSync(candidate)) return candidate;
		}
		return null;
	},
};

export default defineConfig({
	plugins: [selfReference],
	// One React, one styled-components: the workspace packages resolve their own
	// copies (bound to a different React), and a screen rendered from two copies
	// throws "invalid hook call" before it draws a single box.
	resolve: {
		alias: {
			react: path.resolve(here, "node_modules/react"),
			"react-dom": path.resolve(here, "node_modules/react-dom"),
			"styled-components": path.resolve(here, "node_modules/styled-components"),
		},
	},
	test: {
		include: ["tests/**/*.test.ts"],
		testTimeout: 30000,
		hookTimeout: 30000,
	},
});
