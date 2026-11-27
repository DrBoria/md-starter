// @vitest-environment jsdom
import { createRef } from "react";
import type { JSX, RefObject } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useScrollRepaint } from "@md-code/sections/default/data-display/CodeDiff/surface/hooks/scroll.js";

// ── THE PANE SCROLL REPAINTS SYNCHRONOUSLY ──────────────────────────────────
//
// The repaint must be wired straight onto the frame's capture-phase `scroll`
// listener. No requestAnimationFrame, no timeout, no coalescing: a scroll
// event has to repaint on the spot, otherwise a throttled or frozen frame
// callback leaves the ribbons pointing at stale row positions.

const Host = ({ root, onRepaint }: { root: RefObject<HTMLDivElement | null>; onRepaint: () => void }): JSX.Element => {
	useScrollRepaint(root, onRepaint);
	return (
		<div ref={root}>
			<div data-scroller />
		</div>
	);
};

const setup = (): {
	root: RefObject<HTMLDivElement | null>;
	onRepaint: () => void;
	scroller: HTMLElement;
	frame: HTMLElement;
} => {
	const root = createRef<HTMLDivElement>();
	const onRepaint = vi.fn();
	const { container } = render(<Host root={root} onRepaint={onRepaint} />);
	const scroller = container.querySelector("[data-scroller]") as HTMLElement;
	const frame = container.firstElementChild as HTMLElement;
	return { root, onRepaint, scroller, frame };
};

const scroll = (target: HTMLElement): boolean => target.dispatchEvent(new Event("scroll", { bubbles: true }));

describe("useScrollRepaint wires the pane scroll synchronously", () => {
	it("a bubbled scroll on a pane repaints immediately — no await, no timer, no rAF", () => {
		const { onRepaint, scroller } = setup();
		scroll(scroller);
		expect(onRepaint).toHaveBeenCalledTimes(1);
	});

	it("one scroll event repaints exactly once (no coalescing)", () => {
		const { onRepaint, scroller } = setup();
		scroll(scroller);
		expect(onRepaint).toHaveBeenCalledTimes(1);
		scroll(scroller);
		expect(onRepaint).toHaveBeenCalledTimes(2);
	});

	it("unmount detaches the listener: a later scroll does not repaint", () => {
		const root = createRef<HTMLDivElement>();
		const onRepaint = vi.fn();
		const { container, unmount } = render(<Host root={root} onRepaint={onRepaint} />);
		const scroller = container.querySelector("[data-scroller]") as HTMLElement;
		const frame = container.firstElementChild as HTMLElement;
		scroll(scroller);
		expect(onRepaint).toHaveBeenCalledTimes(1);
		unmount();
		scroll(scroller);
		scroll(frame);
		expect(onRepaint).toHaveBeenCalledTimes(1);
	});
});
