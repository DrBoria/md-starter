import React from "react";

import { MenuRow } from "../shared/menu-row";
import { MenuRow as Row } from "../shared/menu-row";

// Both entries render the SAME imported MenuRow. The second one imports it
// under an alias, so any name-based comparison would miss the shared origin —
// the resolved declaration is what makes them one component. Each entry also
// renders real child nodes, which keeps the pair above the evidence-mass law so
// the same-import drop is actually exercised (a lone one-liner is never a finding).
export const DesktopMenuItem = ({ icon, label, hint }: { icon: React.ReactNode; label: string; hint?: string }) => (
	<MenuRow icon={icon} label={label} hint={hint}>
		<span className="sr-only">{label}</span>
		<em className="not-italic text-xs">{hint}</em>
	</MenuRow>
);

export const DesktopMenuSubItem = ({ icon, label, hint }: { icon: React.ReactNode; label: string; hint?: string }) => (
	<Row icon={icon} label={label} hint={hint}>
		<span className="sr-only">{label}</span>
		<em className="not-italic text-xs">{hint}</em>
	</Row>
);
