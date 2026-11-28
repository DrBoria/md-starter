const zIndexes = {
	/** Ambient decoration under the page: textures, loading marks, animated washes. */
	animatedElements: -1,
	/** The page itself: every surface and every element in the normal flow. */
	content: 0,
	/** What covers the page while it is open: a menu, a scrim, a header pinned on scroll. */
	overlay: 100,
	/** The topmost notice a user must read: alerts, toasts, tooltips, popovers. */
	alert: 10000,
};

export type ZIndexName = keyof typeof zIndexes;

export default zIndexes;
