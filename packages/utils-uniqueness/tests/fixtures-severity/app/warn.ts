// A looser rewrite of canon/money.ts — resembles it but is not a copy, so it
// must be reported at severity 1 (warn).

export const describeAmount = (value) => {
	const parts = ["$", String(Math.round(value * 100) / 100)];

	return parts.join("");
};
