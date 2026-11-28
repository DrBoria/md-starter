// ── TAIL ────────────────────────────────────────────────────────────────────
//
// The interesting end of a compound id. `a/b.ts:12:name` repeats a file path that
// another column already shows, so the part after the first colon is the part a
// reader needs — cut to a length that still fits.

/**
 * The text after the first colon of `value`, cut to `length` characters with a
 * trailing ellipsis: `tail("app/x.ts:12:applyOrder", 8)` → `"12:apply…"`.
 * A value without a colon is its own tail.
 */
const tail = (value: string | null | undefined, length = 46): string => {
	const text = String(value ?? "");
	const after = text.includes(":") ? text.slice(text.indexOf(":") + 1) : text;

	return after.length > length ? `${after.slice(0, length)}…` : after;
};

export { tail };
