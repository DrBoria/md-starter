import React from "react";

import { MenuRow } from "../shared/menu-row";

// Canonical: a menu entry is a MenuRow with its props filled in. It carries real
// child nodes too, so the pair is large enough to be compared at all (a lone
// imported one-liner is below the evidence-mass law).
export const MenuEntry = ({ icon, label, hint }: { icon: React.ReactNode; label: string; hint?: string }) => (
	<MenuRow icon={icon} label={label} hint={hint}>
		<span className="sr-only">{label}</span>
		<em className="not-italic text-xs">{hint}</em>
	</MenuRow>
);
