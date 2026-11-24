// A renamed copy of canon/money.ts — must be reported at severity 2 (error).

export const displayCash = (value) => {
	if (value === undefined) return "";
	const scaled = Math.round(value * 100) / 100;

	return `$${scaled.toLocaleString()}`;
};
