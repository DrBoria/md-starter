import type { ReactElement, ReactNode } from "react";
import type { Row as RowModel, Counter, RowTextSpan } from "./types.js";
import { RowText } from "./text.js";
import {
	Above,
	CounterAnchor,
	CounterBadge,
	Entry,
	Explanation,
	InsideEnd,
	Line,
	Plate,
	SelectBox,
	Text,
} from "./styles.js";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";
import { ROW_METRICS } from "@md-code/sections/default/data-display/CodeDiff/constants.js";

/**
 * Board geometry knobs the `@md` contract has no semantic home for (a control
 * size, a pill padding, a line-height). They are JS constants — NOT styled
 * template text — fed to the styled components as transient props, the same
 * `$rowHeight`/`$indent` pattern the row already uses (README §4.4).
 */
const PLATE_WIDTH = ROW_METRICS.PlateWidth;
const COUNTER_BADGE_PADDING = ROW_METRICS.CounterBadgePadding;
const EXPLANATION_LINE_HEIGHT = ROW_METRICS.ExplanationLineHeight;
const SELECT_SIZE = ROW_METRICS.SelectSize;
const SELECT_FONT_SIZE = ROW_METRICS.SelectFontSize;
const SELECT_LINE_HEIGHT = ROW_METRICS.SelectLineHeight;

/** Spaces per tab in the code line (code-display layout — the contract has no
 *  semantic home for tab width) and the universal centering idiom used to pin
 *  an absolutely-positioned box on its anchor (README §4.4: no theme token for
 *  `translate`). Both are JS constants fed as transient props. */
const TAB_SIZE = ROW_METRICS.TabSize;
const CENTER_TRANSFORM = "translate(-50%, -50%)";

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
const RowLine = ({ row, spans, paint, mirrored, rubber, rowHeight }: RowProps): ReactElement => {
	const { chrome } = useBoard();
	return (
		<Line
			$rubber={rubber}
			$rowHeight={rowHeight}
			$mirrored={mirrored}
			$indent={row.indent ?? 0}
			$tabSize={TAB_SIZE}
			data-anchor={String(row.id)}
		>
			{row.plate === undefined ? null : (
				<Plate
					$mirrored={mirrored}
					$plate={PLATE_WIDTH}
					$faint={chrome.faint}
					$edge={chrome.edge}
					$zPlate={chrome.zPlate}
					data-plate
				>
					{row.plate}
				</Plate>
			)}
			<Text $rubber={rubber} $header={row.groupHeader === true}>
				<RowText spans={spans} {...(paint === undefined ? {} : { paint })} />
				{(row.counters ?? []).map((counter: Counter, at: number) => (
					<CounterAnchor key={at} style={{ left: `${counter.from}ch` }}>
						<CounterBadge
							title={counter.title}
							$pad={COUNTER_BADGE_PADDING}
							$edge={chrome.edge}
							$zBadge={chrome.zBadge}
							$center={CENTER_TRANSFORM}
						>
							{counter.text}
						</CounterBadge>
					</CounterAnchor>
				))}
			</Text>
		</Line>
	);
};

/** Renders one row: plate, painted text, counters, explanation and action slots. */
export const Row = ({
	row,
	spans,
	paint,
	explanationInk,
	mirrored,
	rubber,
	rowHeight,
	selected,
	onToggleSelect,
	aboveActions,
	insideActions,
	renderCustom,
}: RowProps): ReactElement => {
	const { chrome, theme } = useBoard();
	const noteInk = explanationInk ?? chrome.dim;
	return (
		<Entry data-item={String(row.id)} data-actions-host $selected={selected}>
			{onToggleSelect === undefined ? null : (
				<SelectBox
					type="button"
					$on={selected === true}
					$size={SELECT_SIZE}
					$fontSize={SELECT_FONT_SIZE}
					$lineHeight={SELECT_LINE_HEIGHT}
					$edge={chrome.edge}
					$zBadge={chrome.zBadge}
					$checkInk={theme.colors.section}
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
			{aboveActions !== undefined ? (
				<Above $mirrored={mirrored} $zAbove={chrome.zAbove}>
					{aboveActions}
				</Above>
			) : null}
			{renderCustom ?? (
				<RowLine row={row} spans={spans} paint={paint} mirrored={mirrored} rubber={rubber} rowHeight={rowHeight} />
			)}
			{row.explanation === undefined ? null : (
				<Explanation $lineHeight={EXPLANATION_LINE_HEIGHT} $plate={PLATE_WIDTH} $ink={noteInk}>
					{row.explanation.text}
				</Explanation>
			)}
			{insideActions !== undefined ? <InsideEnd $zBadge={chrome.zBadge}>{insideActions}</InsideEnd> : null}
		</Entry>
	);
};
