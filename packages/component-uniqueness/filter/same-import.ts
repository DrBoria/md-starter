"use strict";

// drop-same-import — two candidates whose ROOT usage resolves to the SAME
// imported declaration are two USAGES of it, not two duplicates.
//
// The candidates are compared by TypeScript-resolved identity, carried on the
// parsed record as `resolvedFrom` (see playgrounds/react.ts):
//   workspace: file + declared export name (follows re-exports and aliases)
//   package:   specifier + exported name + member path (dotted tags)
// A local name never takes part in the comparison: `import { MenuRow as Row }`
// and `import { MenuRow }` are the same symbol.

const memberPath = (identity) => (identity.member ? `.${identity.member}` : "");

const identityKey = (identity) => {
	if (!identity) return null;
	if (identity.kind === "workspace") return `workspace:${identity.file}#${identity.name}${memberPath(identity)}`;
	if (identity.kind === "package") return `package:${identity.spec}#${identity.exported}${memberPath(identity)}`;
	return null;
};

const labelOf = (identity) =>
	identity.kind === "package"
		? `${identity.spec}#${identity.exported}${memberPath(identity)}`
		: `${identity.name}${memberPath(identity)}`;

const test = (match) => {
	const app = match && match.app ? match.app.resolvedFrom : null;
	const canon = match && match.canon ? match.canon.resolvedFrom : null;
	if (!app || !canon) return null;
	if (identityKey(app) !== identityKey(canon)) return null;
	return `${match.app.name} and ${match.canon.name} both render the imported ${labelOf(canon)} (usage, not a duplicate)`;
};

export const name = "drop-same-import";
export { test, identityKey };
