// ── A STRING, REDUCED TO 32 STABLE BITS ─────────────────────────────────────
//
// A pure, dependency-free hash. Consumers want ONE thing from it: two equal
// strings hash equally, on every machine and every run — so keys derived from it
// can be used as index handles, bucket ids or cache tags without ever being
// persisted as "the" identity of the value.
//
//   - FNV-1a, 32-bit. `Math.imul` keeps the multiply in 32-bit integer space, so
//     the result is the same on every JS engine (a `*` would go through a double
//     and lose the low bits on large inputs).
//   - NOT a cryptographic hash and not collision-free: 32 bits means a corpus of
//     ~10^5 distinct keys already expects a collision. Callers that need
//     identity keep the original string and compare it; the hash only decides
//     WHICH bucket to look in.
//   - No `node:crypto`, no `Math.random`: this module must stay browser-safe and
//     deterministic.

const OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** 32-bit FNV-1a of a string, as an unsigned integer. */
const hash32 = (text: string): number => {
	let hash = OFFSET_BASIS;
	for (let at = 0; at < text.length; at += 1) {
		hash ^= text.charCodeAt(at);
		hash = Math.imul(hash, FNV_PRIME);
	}

	return hash >>> 0;
};

export { hash32 };
