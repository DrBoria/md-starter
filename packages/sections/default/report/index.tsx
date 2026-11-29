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

export { ReportShell, type ReportShellProps } from "./ReportShell/index";
export { SummaryBoard, type SummaryBoardProps } from "./SummaryBoard/index";
export { FindingsTable } from "./FindingsTable/index";
export type { FindingsTableProps } from "./model/screen";
export { GroupBrowser, type GroupBrowserProps } from "./GroupBrowser/index";
export { FolderBrowser, type FolderBrowserProps } from "./FolderBrowser/index";
export { PairBrowser, type PairBrowserProps } from "./PairBrowser/index";
export { Meta, Tone } from "./Detail/index";
export { PairBoard, type PairBoardProps } from "./PairBrowser/board/index";
export { inkOf, defaultTokenize, type PairToken, type PairTokenize } from "./PairBrowser/board/tokens";
export { viewOf, type PairBoardView, type PairEngine } from "./PairBrowser/view";
export { LIST_PAGE, PairList, type PairListProps } from "./PairBrowser/list";
export { PairDetail, type PairDetailProps } from "./PairBrowser/detail";
export { PairPane, type PairPaneProps } from "./PairBrowser/pane/index";
export { PairPanel } from "./PairBrowser/pane/panel";
export type { PairPanelProps } from "./PairBrowser/pane/types";
export { PairLegend, type PairLegendProps, type PairNote } from "./PairBrowser/pane/legend";
export { viewable, matches } from "./PairBrowser/rows";
export { PairModes, type PairMode, type PairModesProps } from "./PairBrowser/modes";
export { buildPairBoard, type PairBoard as PairColumns } from "./model/pair/board";
export { GUTTERS, gutterFor } from "./model/gutter";
export { buildHref, useRoute, TABS } from "./model/hash";
export { PAGE_SIZE, SORTS, sortFindings } from "./model/table";
export { passesFilters, scoreOf } from "./model/filters";
export type { FilterableFinding, FindingDecision, FindingFilters } from "./model/filters";
export type { ReportData, ReportFinding, ReportPair } from "./model/types";
