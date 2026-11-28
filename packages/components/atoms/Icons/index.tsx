import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";
import { ChevronDown, ChevronRight, ChevronUp, Copy, Home, Minimize2, X } from "lucide-react";
import React from "react";

export type NamedSize = "xs" | "sm" | "md" | "lg" | "xl";

/**
 * The icons this package ships: exactly the ones its own atoms and molecules
 * render (see `name="…"` literals in the tree). The table is the only place
 * that imports `lucide-react`, so a consumer bundle carries these seven icons
 * and nothing else. An icon outside the table goes through the `icon` prop.
 */
export const ICONS = {
	ChevronDown,
	ChevronRight,
	ChevronUp,
	Copy,
	Home,
	Minimize2,
	X,
} as const;

export type IconName = keyof typeof ICONS;

export interface LucideIconProps extends Omit<LucideProps, "size"> {
	/** Name from {@link ICONS}. Ignored when `icon` is given. */
	name?: IconName;
	/**
	 * Escape hatch: any icon component (lucide or not) rendered instead of the
	 * named one, so a consumer can draw an icon the table does not map.
	 */
	icon?: ComponentType<LucideProps>;
	size?: number | string | NamedSize;
}

const SIZE_MAP: Record<NamedSize, number> = {
	xs: 16,
	sm: 20,
	md: 24,
	lg: 32,
	xl: 40,
};

/**
 * Resolves a size value to its numeric pixel equivalent
 * @param size - Size value to resolve (named size, number, or string)
 * @returns Resolved numeric size or undefined
 */
const resolveIconSize = (size?: number | string | NamedSize): number | undefined => {
	if (size === undefined) return undefined;

	if (typeof size === "number") return size;

	if (typeof size === "string") {
		// Check if it's a named size
		if (size in SIZE_MAP) return SIZE_MAP[size as NamedSize];

		// Check if it's a numeric string
		const numericSize = Number(size);
		if (!isNaN(numericSize)) return numericSize;
	}

	return undefined;
};

/**
 * Renders a mapped Lucide icon by name, or any icon component via `icon`.
 *
 * @example
 * // Basic usage
 * <LucideIcon name="ChevronDown" />
 *
 * @example
 * // With named size
 * <LucideIcon name="Copy" size="md" />
 *
 * @example
 * // Escape hatch: an icon the table does not map
 * <LucideIcon icon={Settings} size="sm" />
 */
/** @component */
export const LucideIcon: React.FC<LucideIconProps> = ({ name, icon, size, color, ...props }) => {
	if (!icon && !name) {
		console.warn("No icon name or icon component provided to LucideIcon");
		return null;
	}

	const IconComponent = icon ?? (name ? (ICONS[name] as ComponentType<LucideProps> | undefined) : undefined);

	if (!IconComponent) {
		console.warn(`Lucide icon "${name}" is not mapped in atoms/Icons (ICONS)`);
		return null;
	}

	try {
		return <IconComponent size={resolveIconSize(size)} color={color} {...props} />;
	} catch (error) {
		console.error(`Error rendering Lucide icon "${name}":`, error);
		return null;
	}
};

export default LucideIcon;
