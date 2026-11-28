// The report's hash router: `#/pair?id=duplicate:src/a.ts#foo=>src/utils.ts#bar`.
//
// Deep links matter here — a pair is something a reader sends to a colleague —
// and five routes need no dependency. The tab set is fixed by the report, so it
// lives next to the parse that validates it.

import { useEffect, useState } from "react";

/** The report's tabs, in the order the router accepts them. */
export const TABS = ["summary", "groups", "folders", "findings", "pair"] as const;

/** One parsed route: the tab and its query parameters. */
export interface ReportRoute {
	tab: string;
	params: Record<string, string>;
}

const parseHash = (): ReportRoute => {
	const raw = window.location.hash.replace(/^#\/?/, "");
	const [path, query = ""] = raw.split("?");
	const params = Object.fromEntries(new URLSearchParams(query));
	const tab = (TABS as readonly string[]).includes(path) ? path : "summary";

	return { tab, params };
};

/** The link for a tab and its parameters; empty values are dropped. */
export const buildHref = (tab: string, params: Record<string, string | null | undefined> = {}): string => {
	const clean = Object.entries(params).filter(([, value]) => value != null && value !== "");
	const qs = new URLSearchParams(clean as [string, string][]).toString();

	return `#/${tab}${qs ? `?${qs}` : ""}`;
};

/** The current route, kept in sync with the address bar and defaulted to summary. */
export const useRoute = (): ReportRoute => {
	const [route, setRoute] = useState(parseHash);

	useEffect(() => {
		const onChange = (): void => setRoute(parseHash());
		window.addEventListener("hashchange", onChange);
		if (!window.location.hash) window.location.hash = "#/summary";

		return () => window.removeEventListener("hashchange", onChange);
	}, []);

	return route;
};
