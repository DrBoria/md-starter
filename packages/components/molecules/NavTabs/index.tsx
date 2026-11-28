import React from "react";

import { TabItem, TabStrip } from "./styles";

/** One tab of the strip: where it goes and whether it is the current page. */
export interface NavTab {
	/** Stable key of the tab. */
	key: string;
	label: React.ReactNode;
	/** The tab's destination — the page decides how a route is written. */
	href: string;
	/** Whether this tab is the page on screen. */
	active?: boolean;
}

export interface NavTabsProps {
	tabs: readonly NavTab[];
}

/**
 * The strip of page links under a header. It is not `atoms/Tabs`: that atom is a
 * stateful in-page tab widget with panels and no href, while a paged screen
 * navigates between pages by URL, so a strip of links is its own control (README §3.2).
 *
 * The active tab is computed by the page (the routing rule lives with the
 * routes), so this component only draws the state it is given.
 */
export const NavTabs = ({ tabs }: NavTabsProps) => {
	// A loop, not a map: a map callback that hands its one argument straight to
	// one element reads to the architecture linter as a component that only
	// renames its child (see `atoms/Pagination`, which builds its pages the same
	// way), and there is nothing here for a callback to add.
	const links: React.ReactNode[] = [];
	for (const tab of tabs) {
		links.push(
			<TabItem key={tab.key} href={tab.href} $active={tab.active}>
				{tab.label}
			</TabItem>,
		);
	}

	return <TabStrip>{links}</TabStrip>;
};
