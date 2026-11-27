/**
 * code-diff · public API.
 *
 * The model helpers (no React, no DOM, no colour) plus every feature's types.
 * The React entry is `./index` (the section, one folder up).
 */

// Model helpers used by the uniqueness domains.
export {
	diffLines,
	diffWords,
	ROW,
	DIFF,
	type Span,
	type LineRow,
	type LineCell,
	type Word,
	type DiffOptions,
	type RowType,
} from "@md-code/sections/default/data-display/CodeDiff/rows/diff.js";
export {
	resolveLanes,
	locate,
	rangeOf,
	cellText,
	pairTwins,
	normRowText,
	pairText,
	pairLinesByText,
	segmentPairs,
	rowTextsOf,
	type RowTexts,
	type Segment,
	type SegmentPair,
	type MarkRow,
	type MarkCell,
	type MemberLink,
	type MemberLinkEnd,
	type Located,
	type KeyedMark,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/model.js";
export {
	buildConnections,
	type RowLink,
	type BandCaption,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/group.js";
// Feature types.
export type {
	Row,
	RowId,
	RowRef,
	RowTextSpan,
	TextRangeHighlight,
	Counter,
	ExplanationNote,
	Token,
	Box,
} from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
export type {
	Column,
	SyncGroup,
	Fit,
	Layout,
	ConnectedMap,
} from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
export type {
	Ribbon,
	RibbonEnd,
	RibbonTextAnchor,
	RibbonConnector,
	MeasuredRibbon,
} from "@md-code/sections/default/data-display/CodeDiff/ribbon/types.js";
export type {
	BoardAction,
	ActionEntity,
	ActionPlacement,
	ActionVariant,
	ActionParams,
} from "@md-code/sections/default/data-display/CodeDiff/components/types.js";
export type {
	BoardProps,
	BoardState,
	BoardConfig,
	ResolvedConfig,
	RowRender,
	ColumnRender,
} from "@md-code/sections/default/data-display/CodeDiff/board/types.js";
export type {
	Events,
	EventMap,
	EventName,
	EventHandler,
	BoardEvent,
	RowEventMap,
	ColumnEventMap,
	RibbonEventMap,
	BoardEventMap,
} from "@md-code/sections/default/data-display/CodeDiff/board/events.js";
export { resolveConfig, DEFAULT_CONFIG } from "@md-code/sections/default/data-display/CodeDiff/config.js";
export { adaptLegacyBoard } from "@md-code/sections/default/data-display/CodeDiff/board/legacy.js";
export type {
	LegacyBoard,
	LegacyColumn,
	LegacyItem,
	LegacyConnection,
	LegacyBlock,
	AdaptedBoard,
} from "@md-code/sections/default/data-display/CodeDiff/board/legacy.js";
