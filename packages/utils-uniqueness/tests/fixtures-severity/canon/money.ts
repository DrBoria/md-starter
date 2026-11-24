// Canonical util for the severity fixture (plain JS syntax so espree can parse
// it; ts-morph sees the same body). A renamed copy is an ERROR; a looser rewrite
// is a WARN.

export const formatMoney = (amount) => {
	if (amount === undefined) return "";
	const rounded = Math.round(amount * 100) / 100;

	return `$${rounded.toLocaleString()}`;
};
