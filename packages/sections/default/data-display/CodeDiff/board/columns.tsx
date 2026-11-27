import type { ReactElement } from "react";
import type { BoardProps } from "./types.js";
import { Cell, Corridor } from "./layout.js";
import { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/index.js";
import { RibbonConnector } from "@md-code/sections/default/data-display/CodeDiff/ribbon/connector.js";
import { Actions } from "@md-code/sections/default/data-display/CodeDiff/components/Actions.js";
import { useBoard } from "./provider.js";
import type { ConnectedMap } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { TextRangeHighlight } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { RibbonGeometry } from "@md-code/sections/default/data-display/CodeDiff/ribbon/hooks/geometry.js";
import type { SurfaceLayout } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";

/**
 * The columns row of the board: one cell per column, a corridor after some of
 * them, and the connector action icons (WebStorm merge) inside each corridor.
 */
export interface BoardColumnsProps {
	readonly props: BoardProps;
	readonly connected: ConnectedMap;
	readonly highlights: ReadonlyMap<string, ReadonlyMap<string, readonly TextRangeHighlight[]>>;
	readonly hotRibbon: string | null;
	readonly geometry: RibbonGeometry;
	readonly layout: SurfaceLayout | null;
	readonly onLayout: () => void;
}

export const BoardColumns = ({
	props,
	connected,
	highlights,
	hotRibbon,
	geometry,
	layout,
	onLayout,
}: BoardColumnsProps): ReactElement => {
	const { config, state, emit, chrome } = useBoard();
	const actions = props.actions ?? [];
	const connectorActions = actions.filter((a) => a.entity === "ribbon" && a.placement === "connector");
	const corridorIndexOf = (from: string): number => props.columns.findIndex((c) => c.id === from);

	return (
		<>
			{props.columns.map((column, index) => {
				const Render = props.renderers?.[column.id];
				const corridor = props.corridors?.[index];
				return (
					<div key={column.id} style={{ display: "contents" }}>
						<Cell
							data-column={column.id}
							$cap={column.cap === true}
							$bounded={config.boardHeight !== undefined}
							$zPlate={chrome.zPlate}
						>
							{Render !== undefined ? (
								<Render column={column} />
							) : (
								<Column
									column={column}
									connected={connected.get(column.id)}
									highlights={highlights.get(column.id)}
									hotRibbon={hotRibbon}
									onLayout={onLayout}
								/>
							)}
						</Cell>
						{corridor === undefined ? null : (
							<Corridor data-corridor={index}>
								{connectorActions.length === 0
									? null
									: geometry.measured.flatMap(({ ribbon, shape }) =>
											shape.connectors
												.filter((connector) => corridorIndexOf(connector.from) === index)
												.map((connector) => (
													<RibbonConnector
														key={`${ribbon.id}-${connector.from}-${connector.to}`}
														connector={connector}
														originX={layout?.columns.get(column.id)?.left ?? 0}
													>
														<Actions
															actions={actions}
															entity="ribbon"
															placement="connector"
															params={{ ribbon, selected: state.state.selected }}
															emit={emit}
														/>
													</RibbonConnector>
												)),
										)}
							</Corridor>
						)}
					</div>
				);
			})}
		</>
	);
};
