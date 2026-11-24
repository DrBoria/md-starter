import React from "react";

interface PaperDupProps {
	children: React.ReactNode;
	elevation?: number;
}

const PaperDup = ({ children, elevation = 1 }: PaperDupProps) => {
	return (
		<div className={`rounded-lg bg-white p-4 shadow-${elevation}`}>
			<span className="block text-xs font-medium text-gray-500">Elevation {elevation}</span>
			<div className="mt-2 text-sm text-gray-900">{children}</div>
		</div>
	);
};

export default PaperDup;
