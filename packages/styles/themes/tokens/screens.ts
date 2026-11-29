import type { ThemeInterface } from "@md-code/styles/types";

const sizes = {
	mobileWidth: 320,
	tabletWidth: 600,
	desktopWidth: 1600,

	mobileHeight: 640,
	tabletHeight: 720,
	desktopHeight: 980,
};

export const devices = {
	mobile: `(min-width: ${sizes.mobileWidth}px)`,
	tablet: `(min-width: ${sizes.tabletWidth}px)`,
	desktop: `(min-width: ${sizes.desktopWidth}px)`,
};

const screens = {
	mobile: {
		device: devices.mobile,
		height: sizes.mobileHeight,
		width: sizes.mobileWidth,
	},
	tablet: {
		device: devices.tablet,
		height: sizes.tabletHeight,
		width: sizes.tabletWidth,
	},
	desktop: {
		device: devices.desktop,
		height: sizes.desktopHeight,
		width: sizes.desktopWidth,
	},
} satisfies ThemeInterface["screens"];

export default screens;
