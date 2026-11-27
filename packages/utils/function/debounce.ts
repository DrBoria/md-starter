// ── DEBOUNCE ────────────────────────────────────────────────────────────────
//
// Calls are collapsed: only the LAST arguments of a burst reach the target, once
// the burst has been quiet for `delay` milliseconds.

/**
 * Wrap `target` so that a burst of calls runs it once, with the last arguments,
 * `delay` ms after the burst ends. The returned function keeps the argument
 * types of the target and returns nothing.
 */
const debounce = <Arguments extends unknown[]>(target: (...arguments_: Arguments) => void, delay: number) => {
	let timerId: ReturnType<typeof setTimeout> | null = null;

	return (...passedArguments: Arguments): void => {
		if (timerId !== null) {
			clearTimeout(timerId);
		}

		timerId = setTimeout(() => {
			target(...passedArguments);
			timerId = null;
		}, delay);
	};
};

export { debounce };
