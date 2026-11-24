import React from "react";

// Canonical: a plain HTML card (no imported component in its root).
export const PanelCard = ({ title, body }: { title: string; body: string }) => {
	return (
		<section className="flex flex-col gap-2 rounded border border-gray-200 bg-white p-4">
			<h2 className="text-lg font-semibold text-gray-900">{title}</h2>
			<p className="text-sm text-gray-600">{body}</p>
		</section>
	);
};
