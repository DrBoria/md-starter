// The page's screens, declared ONCE: the key the address bar names, the label the
// tab strip shows, and whether the tab is a top-level entry.
//
// THREE tabs, because there are three questions worth an entry: what the run
// concluded (summary), where it is (by folder), which rows are worth opening
// (findings). "By similarity" and the single pair stay reachable pages without a
// tab of their own.

export interface Route {
	key: string;
	label: string;
	/** A page reachable by link but not offered as a tab. */
	nav?: boolean;
}

export const ROUTES: readonly Route[] = [
	{ key: "summary", label: "Summary" },
	{ key: "folders", label: "By folder" },
	{ key: "findings", label: "Findings" },
	{ key: "groups", label: "By similarity", nav: false },
	{ key: "pair", label: "Pair", nav: false },
];

/** The tab strip entries, in declaration order. */
export const NAV = ROUTES.filter((route) => route.nav !== false).map(({ key, label }) => ({ key, label }));
