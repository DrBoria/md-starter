import React from "react";
import { Badge } from "@mui/material";

interface MuiBadgeDupProps {
	children: React.ReactNode;
	variant?: "default" | "primary" | "danger";
}

const MuiBadgeDup = ({ children, variant = "default" }: MuiBadgeDupProps) => {
	const color = variant === "primary" ? "primary" : variant === "danger" ? "error" : "default";

	return (
		<Badge color={color} variant="dot" overlap="circular">
			<svg className="h-2 w-2" viewBox="0 0 8 8" aria-hidden="true">
				<circle cx="4" cy="4" r="4" />
			</svg>
			<span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-800">
				{children}
			</span>
		</Badge>
	);
};

export default MuiBadgeDup;
