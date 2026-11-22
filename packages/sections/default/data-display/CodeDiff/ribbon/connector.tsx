import type { ReactElement, ReactNode } from "react";
import type { RibbonConnector as Connector } from "./types.js";
import { Holder } from "./styles.js";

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
export const RibbonConnector = ({ connector, originX = 0, children }: RibbonConnectorProps): ReactElement => (
	<Holder $x={connector.cx - originX} $y={connector.cy} data-connector-actions={`${connector.from}->${connector.to}`}>
		{children}
	</Holder>
);
