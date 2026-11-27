import type { ReactElement } from "react";
import type { RowId } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { RowSlot } from "@md-code/sections/default/data-display/CodeDiff/rows/hooks/fold.js";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";
import { Fold, FoldText } from "./styles.js";

type FoldSlot = Extract<RowSlot, { kind: "fold" }>;

/**
 * A folded run of unconnected rows: a dashed "… N lines" button that reveals
 * them. Zero-height anchors keep the fold measurable, so ribbons still attach
 * to folded rows exactly.
 */
export interface ColumnFoldProps {
	readonly slot: FoldSlot;
	readonly columnId: string;
}

/** Renders one folded run as a reveal button with one measurable anchor per row. */
export const ColumnFold = ({ slot, columnId }: ColumnFoldProps): ReactElement => {
	const { config, state, emit, chrome } = useBoard();
	return (
		<Fold
			type="button"
			$rowHeight={config.rowHeight}
			$edge={chrome.edge}
			$faint={chrome.faint}
			data-fold
			data-fold-count={slot.count}
			onClick={() => {
				state.setRevealed(true);
				emit("row:show", { rows: slot.ids.map((id: RowId) => ({ column: columnId, row: id })) });
			}}
		>
			{slot.ids.map((id) => (
				<span
					key={String(id)}
					data-anchor={String(id)}
					style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
				/>
			))}
			<FoldText>{config.foldLabel(slot.count)}</FoldText>
		</Fold>
	);
};
