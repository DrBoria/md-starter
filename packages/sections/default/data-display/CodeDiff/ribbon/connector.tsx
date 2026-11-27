import type { ReactElement, ReactNode } from "react";
import type { RibbonConnector as Connector } from "./types.js";
import { Holder } from "./styles.js";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";

/** The universal centering idiom: pin an absolutely-positioned anchor on its
 *  point by shifting half its own box back. No theme token describes
 *  `translate` (README §4.4), so it arrives as a JS constant transient prop. */
const CENTER_TRANSFORM = "translate(-50%, -50%)";

/**
 * The connector piece between two columns, positioned in the corridor. It hosts
 * the shared `Actions` component in WebStorm style: merge icons (apply left /
 * right / both, stage) sit INSIDE the connector, revealed on hover.
 */
export interface RibbonConnectorProps {
	readonly connector: Connector;
	/** Left edge of the corridor cell, so root-absolute cx becomes cell-relative. */
	readonly originX?: number;
	readonly children?: ReactNode;
}

/** Renders the corridor connector anchor and hosts its merge actions. */
export const RibbonConnector = ({ connector, originX = 0, children }: RibbonConnectorProps): ReactElement => {
	const { chrome } = useBoard();
	return (
		<Holder
			$x={connector.cx - originX}
			$y={connector.cy}
			$zBadge={chrome.zBadge}
			$center={CENTER_TRANSFORM}
			data-connector-actions={`${connector.from}->${connector.to}`}
		>
			{children}
		</Holder>
	);
};
