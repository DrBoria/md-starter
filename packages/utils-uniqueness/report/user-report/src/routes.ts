// The report's tabs, declared ONCE.
//
// The frame renders the labels and the router says which one is open, so the
// order and the label of a screen cannot drift between the two.

/** One top-level entry of the report. `nav: false` screens are deep links only. */
export interface Route {
	key: string;
	label: string;
	nav?: boolean;
}

export const ROUTES: readonly Route[] = [
	{ key: "summary", label: "Summary" },
	{ key: "folders", label: "By folder" },
	{ key: "findings", label: "Findings" },
	{ key: "groups", label: "By similarity", nav: false },
	{ key: "pair", label: "Pair", nav: false },
];

/** The tab strip's entries, in declaration order. */
export const NAV: readonly { key: string; label: string }[] = ROUTES.filter((route) => route.nav !== false).map(
	({ key, label }) => ({ key, label }),
);
