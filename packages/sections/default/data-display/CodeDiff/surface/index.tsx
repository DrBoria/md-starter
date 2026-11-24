import { forwardRef } from "react";
import type { ReactElement, ReactNode, Ref } from "react";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";
import { Layer } from "./styles.js";

/** The backdrop layer's props: pointer handlers plus optional children (the ribbons). */
interface SurfaceProps {
	children?: ReactNode;
	onPointerOver?: (e: React.PointerEvent<SVGSVGElement>) => void;
	onPointerLeave?: () => void;
	onClick?: (e: React.PointerEvent<SVGSVGElement>) => void;
}

/** The render body of the backdrop; it only forwards the layer and its handlers. */
const SurfaceView = ({ children, ...handlers }: SurfaceProps, ref: Ref<SVGSVGElement>): ReactElement => {
	const { chrome } = useBoard();
	return (
		<Layer ref={ref} $zSurface={chrome.zSurface} {...handlers}>
			{children}
		</Layer>
	);
};

/**
 * The backdrop layer: an absolutely-positioned SVG under the columns. Ribbons
 * paint into it imperatively; the Surface itself holds no logic. Columns sit
 * above it (z-index 2) so a band is a background, never a curtain over text.
 */
export const Surface = forwardRef(SurfaceView);
Surface.displayName = "Surface";
