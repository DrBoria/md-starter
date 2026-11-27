import React from "react";

const FullBadgeDup = ({
	children,
	variant = "default",
}: {
	children: React.ReactNode;
	variant?: "default" | "primary" | "danger";
}) => {
	const cls =
		variant === "primary"
			? "bg-blue-100 text-blue-800"
			: variant === "danger"
				? "bg-red-100 text-red-800"
				: "bg-gray-100 text-gray-800";

	return (
		<span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
			<svg className="h-2 w-2" viewBox="0 0 8 8" aria-hidden="true">
				<circle cx="4" cy="4" r="4" />
			</svg>
			<span className="truncate">{children}</span>
		</span>
	);
};

export default FullBadgeDup;
