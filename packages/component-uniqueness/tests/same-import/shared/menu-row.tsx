import React from "react";

type MenuRowProps = { icon: React.ReactNode; label: string; hint?: string };

// One library row. Every menu entry in the app is a USAGE of this component —
// two entries that render it must never be reported as duplicates of each other.
export const MenuRow = ({ icon, label, hint }: MenuRowProps) => {
	return (
		<div className="flex items-center gap-2 rounded px-3 py-2">
			<span className="inline-flex size-4 shrink-0 items-center justify-center">{icon}</span>
			<span className="flex-1 text-sm">{label}</span>
			{hint ? <span className="text-xs text-gray-500">{hint}</span> : null}
		</div>
	);
};
