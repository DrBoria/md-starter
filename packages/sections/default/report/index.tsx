// The report section: the six surfaces every scanner report is made of, plus the
// model helpers a report's own glue needs.
//
//   ReportShell   — the page frame, header, tab strip and the tone legend
//   SummaryBoard  — the counters, the kind breakdown and the biggest groups
//   FindingsTable — every finding, filterable by kind, signal and text
//   GroupBrowser  — findings grouped by similarity, openable to a pair
//   FolderBrowser — the by-folder tree over the shared tree section
//   PairBrowser   — one pair's diff, drawn by the code-diff board
//
// The section owns layout and drawing. Everything a report says in its OWN words
// (its counters, its kind labels, its status keys, its router) arrives as props:
// no product vocabulary lives here.

export { ReportShell, type ReportShellProps } from "./ReportShell/index.js";
export { SummaryBoard, type SummaryBoardProps } from "./SummaryBoard/index.js";
export { FindingsTable } from "./FindingsTable/index.js";
export type { FindingsTableProps } from "./model/screen.js";
export { GroupBrowser, type GroupBrowserProps } from "./GroupBrowser/index.js";
export { FolderBrowser, type FolderBrowserProps } from "./FolderBrowser/index.js";
export { PairBrowser, type PairBrowserProps } from "./PairBrowser/index.js";
export { Meta, Tone } from "./Detail/index.js";
export { PairBoard, type PairBoardProps } from "./PairBrowser/board/index.js";
export { inkOf, defaultTokenize, type PairToken, type PairTokenize } from "./PairBrowser/board/tokens.js";
export { viewOf, type PairBoardView, type PairEngine } from "./PairBrowser/view.js";
export { LIST_PAGE, PairList, type PairListProps } from "./PairBrowser/list.js";
export { PairDetail, type PairDetailProps } from "./PairBrowser/detail.js";
export { PairPane, type PairPaneProps } from "./PairBrowser/pane/index.js";
export { PairPanel } from "./PairBrowser/pane/panel.js";
export type { PairPanelProps } from "./PairBrowser/pane/types.js";
export { PairLegend, type PairLegendProps, type PairNote } from "./PairBrowser/pane/legend.js";
export { viewable, matches } from "./PairBrowser/rows.js";
export { PairModes, type PairMode, type PairModesProps } from "./PairBrowser/modes.js";
export { buildPairBoard, type PairBoard as PairColumns } from "./model/pair/board.js";
export { GUTTERS, gutterFor } from "./model/gutter.js";
export { buildHref, useRoute, TABS } from "./model/hash.js";
export { PAGE_SIZE, SORTS, sortFindings } from "./model/table.js";
export { passesFilters, scoreOf } from "./model/filters.js";
export type { FilterableFinding, FindingDecision, FindingFilters } from "./model/filters.js";
export type { ReportData, ReportFinding, ReportPair } from "./model/types.js";
