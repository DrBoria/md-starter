// ── BYTES ───────────────────────────────────────────────────────────────────
//
// A size in bytes written the way a file manager writes it: kilobytes below one
// megabyte, one decimal of a megabyte above. The unit is always base 1024.

/** Bytes in a kilobyte, and in a megabyte. */
const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * 1024;

/**
 * `bytes(1536)` → `"2 kB"`, `bytes(3.5 * 1024 * 1024)` → `"3.5 MB"`.
 */
const bytes = (n: number): string =>
	n >= BYTES_PER_MB ? `${(n / BYTES_PER_MB).toFixed(1)} MB` : `${Math.round(n / BYTES_PER_KB)} kB`;

export { bytes };
