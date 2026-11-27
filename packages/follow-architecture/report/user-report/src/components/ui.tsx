// The report's small UI vocabulary is the SHARED one (`@md-code/components`
// `report-ui`): the panel, its head and title, the subtle/mono inks, the badge,
// the empty state, the search box, and the stat strip. This module is the
// report's re-export point plus the one piece the report owns — the CATEGORY
// badge, which reads this app's `categoryColor` (structure / entity / rule).
//
// One owner per component: the screens import from here, and here the atoms come
// from the shared package, never a local copy.

import React from "react";

import { Badge } from "@md-code/components/report-ui";
import { categoryColor } from "@md-code/follow-architecture/report/user-report/src/theme.js";

export * from "@md-code/components/report-ui";

export const CategoryBadge = ({ category }: { category: string }): React.JSX.Element => (
	<Badge color={categoryColor(category)}>{category === "entity" ? "code entity" : category}</Badge>
);
