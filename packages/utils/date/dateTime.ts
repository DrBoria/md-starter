// ── DATE TIME ───────────────────────────────────────────────────────────────
//
// A timestamp written out: both date and time, in the locale of the machine that
// renders it.

/**
 * `dateTime("2024-05-01T10:00:00.000Z")` → the same instant as a local date and
 * time string. A value that is not a date prints as the string it was.
 */
const dateTime = (iso: string | null | undefined): string => {
	try {
		return new Date(String(iso ?? "")).toLocaleString();
	} catch {
		return String(iso ?? "");
	}
};

export { dateTime };
