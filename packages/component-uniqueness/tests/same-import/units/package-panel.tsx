import React from "react";
import { Box } from "@mui/material";
import { Tooltip as TooltipPrimitive } from "@radix-ui/react-tooltip";

// Parse-only fixtures: both roots are PACKAGE imports (their sources live in
// node_modules, which the AST parser does not read). The identity is therefore
// the specifier + exported name — plus the member path for a dotted tag.
export const PackagePanel = ({ children }: { children: React.ReactNode }) => (
	<Box className="flex flex-col gap-2 p-4">{children}</Box>
);

export const PackageTooltipTrigger = ({ children }: { children: React.ReactNode }) => (
	<TooltipPrimitive.Trigger className="rounded px-2 py-1">{children}</TooltipPrimitive.Trigger>
);
