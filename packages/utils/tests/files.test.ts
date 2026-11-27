import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { findRepoRoot, walk } from "../node/files";

// Every test owns a throwaway tree; nothing here touches the real repository.
const stands: string[] = [];

const stand = (): string => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "utils-files-"));
	stands.push(dir);

	return dir;
};

afterEach(() => {
	for (const dir of stands.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const write = (root: string, rel: string, content: string): string => {
	const abs = path.join(root, rel);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, content);

	return abs;
};

const rel = (root: string, files: string[]): string[] =>
	files.map((file) => path.relative(root, file).split(path.sep).join("/")).sort();

describe("walk — extensions and skipped folders", () => {
	it("keeps files by extension suffix and skips the ignore list", () => {
		const root = stand();
		write(root, "a.ts", "");
		write(root, "b.tsx", "");
		write(root, "c.md", "");
		write(root, "dist/built.ts", "");
		write(root, "nested/deep/d.js", "");

		expect(rel(root, walk(root, [".ts", ".tsx"], ["dist"]))).toEqual(["a.ts", "b.tsx"]);
		expect(rel(root, walk(root, [".ts", ".js"], ["dist"]))).toEqual(["a.ts", "nested/deep/d.js"]);
	});
});

describe("walk — dot entries", () => {
	it("skips dot files and dot folders by default", () => {
		const root = stand();
		write(root, "a.ts", "");
		write(root, ".hidden.ts", "");
		write(root, ".config/b.ts", "");

		expect(rel(root, walk(root, [".ts"], []))).toEqual(["a.ts"]);
	});

	it("visits them when dot is asked for", () => {
		const root = stand();
		write(root, "a.ts", "");
		write(root, ".hidden.ts", "");
		write(root, ".config/b.ts", "");

		expect(rel(root, walk(root, [".ts"], [], { dot: true }))).toEqual([".config/b.ts", ".hidden.ts", "a.ts"]);
	});
});

describe("walk — unreadable folders", () => {
	it("reports the folder instead of failing the walk", () => {
		const root = stand();
		write(root, "a.ts", "");
		const dir = path.join(root, "locked");
		fs.mkdirSync(dir);
		write(root, "locked/inside.ts", "");
		let locked = true;
		try {
			fs.chmodSync(dir, 0o000);
			// A privileged user still reads it; then there is nothing to report.
			fs.readdirSync(dir);
			locked = false;
		} catch {
			// The folder is unreadable for this user — the case under test.
		}
		const seen: string[] = [];
		try {
			expect(
				rel(
					root,
					walk(root, [".ts"], [], {
						onUnreadable: (folder, error) => {
							seen.push(`${path.basename(folder)}:${error instanceof Error ? "error" : "unknown"}`);
						},
					}),
				),
			).toEqual(locked ? ["a.ts"] : ["a.ts", "locked/inside.ts"]);
		} finally {
			fs.chmodSync(dir, 0o755);
		}

		if (locked) expect(seen).toEqual(["locked:error"]);
	});
});

describe("findRepoRoot", () => {
	it("walks up to the marker and honours requirePackageJson", () => {
		const root = stand();
		fs.mkdirSync(path.join(root, ".git"));
		const nested = path.join(root, "packages", "app");
		fs.mkdirSync(nested, { recursive: true });

		expect(findRepoRoot(nested)).toBe(root);
		expect(findRepoRoot(nested, [".git"], { requirePackageJson: true })).toBe(null);
		write(root, "package.json", "{}\n");
		expect(findRepoRoot(nested, [".git"], { requirePackageJson: true })).toBe(root);
	});
});
