import type { ReactElement, ReactNode } from "react";
import type { Row as RowModel, Counter, RowTextSpan } from "./types.js";
import { RowText } from "./text.js";
import { Above, CounterAnchor, CounterBadge, Entry, Explanation, InsideEnd, Line, Plate, SelectBox, Text } from "./styles.js";

/**
 * The dumb row: number plate + text + counters + explanation + action slots.
 * It receives resolved spans and colours and reports pointer events upward; it
 * holds no folding, grouping or tone logic (those live in the row/column hooks).
 */

export interface RowProps {
	readonly row: RowModel;
	readonly spans: readonly RowTextSpan[];
	readonly paint?: string;
	readonly explanationInk?: string;
	readonly mirrored: boolean;
	readonly rubber: boolean;
	readonly rowHeight: number;
	readonly selected?: boolean;
	/** When set, a selection checkbox is drawn and calls this on click. */
	readonly onToggleSelect?: () => void;
	readonly aboveActions?: ReactNode;
	readonly insideActions?: ReactNode;
	readonly renderCustom?: ReactNode;
}

/** The number plate + text + counters of one row (the custom render replaces it). */
const RowLine = ({ row, spans, paint, mirrored, rubber, rowHeight }: RowProps): ReactElement => (
	<Line $rubber={rubber} $rowHeight={rowHeight} $mirrored={mirrored} $indent={row.indent ?? 0} data-anchor={String(row.id)}>
		{row.plate === undefined ? null : <Plate $mirrored={mirrored}>{row.plate}</Plate>}
		<Text $rubber={rubber} $header={row.groupHeader === true}>
			<RowText spans={spans} {...(paint === undefined ? {} : { paint })} />
			{(row.counters ?? []).map((counter: Counter, at: number) => (
				<CounterAnchor key={at} style={{ left: `${counter.from}ch` }}>
					<CounterBadge title={counter.title}>{counter.text}</CounterBadge>
				</CounterAnchor>
			))}
		</Text>
	</Line>
);

/** Renders one row: plate, painted text, counters, explanation and action slots. */
export const Row = ({ row, spans, paint, explanationInk, mirrored, rubber, rowHeight, selected, onToggleSelect, aboveActions, insideActions, renderCustom }: RowProps): ReactElement => (
	<Entry data-item={String(row.id)} data-actions-host $selected={selected}>
		{onToggleSelect === undefined ? null : (
			<SelectBox
				type="button"
				$on={selected === true}
				data-action="select"
				title={selected === true ? "deselect row" : "select row"}
				onClick={(event) => {
					event.stopPropagation();
					onToggleSelect();
				}}
			>
				{selected === true ? "✓" : ""}
			</SelectBox>
		)}
		{aboveActions !== undefined ? <Above $mirrored={mirrored}>{aboveActions}</Above> : null}
		{renderCustom ?? <RowLine row={row} spans={spans} paint={paint} mirrored={mirrored} rubber={rubber} rowHeight={rowHeight} />}
		{row.explanation === undefined ? null : <Explanation {...(explanationInk === undefined ? {} : { $ink: explanationInk })}>{row.explanation.text}</Explanation>}
		{insideActions !== undefined ? <InsideEnd>{insideActions}</InsideEnd> : null}
	</Entry>
);
