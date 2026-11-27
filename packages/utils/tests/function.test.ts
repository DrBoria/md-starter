import { afterEach, describe, expect, it, vi } from "vitest";

import { debounce } from "../function/index.js";

afterEach(() => {
	vi.useRealTimers();
});

describe("debounce", () => {
	it("runs once with the last arguments after the delay", () => {
		vi.useFakeTimers();
		const seen: string[] = [];
		const target = (value: string): void => {
			seen.push(value);
		};
		const debounced = debounce(target, 50);

		debounced("a");
		debounced("b");
		debounced("c");
		expect(seen).toEqual([]);

		vi.advanceTimersByTime(50);
		expect(seen).toEqual(["c"]);
	});

	it("starts a new delay on every call of a burst", () => {
		vi.useFakeTimers();
		const target = vi.fn();
		const debounced = debounce(target, 50);

		debounced();
		vi.advanceTimersByTime(40);
		debounced();
		vi.advanceTimersByTime(40);
		expect(target).not.toHaveBeenCalled();

		vi.advanceTimersByTime(10);
		expect(target).toHaveBeenCalledTimes(1);
	});
});
