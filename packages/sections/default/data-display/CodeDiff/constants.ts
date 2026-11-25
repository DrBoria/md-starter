// ── THE VIEW'S OWN VOCABULARY ──────────────────────────────────────────────
//
// Only the words the diff engine needs to align two texts. No colours, no
// domain: a row type and the token splitter are display facts, the same for any
// model that hands the view two spans.

/** The kinds of row a line diff produces. */
export const ROW = {
	Equal: "equal",
	Change: "change",
	Add: "add",
	Remove: "remove",
	Fold: "fold",
} as const;

export type RowType = (typeof ROW)[keyof typeof ROW];

/** Diff limits: how much context stays visible, and when a line is too big to word-diff. */
export const DIFF = {
	Context: 3,
	MaxWordTokens: 400,
} as const;

// How a line is cut into comparable words: identifiers, runs of space, and single
// punctuation marks. NOT frozen — a global regex carries `lastIndex`.
export const WORD_TOKEN_RE = /[\w$]+|\s+|[^\w$\s]/g;

// ── RIBBON ALGORITHM CONSTANTS ─────────────────────────────────────────────
//
// Domain constants of the ribbon GEOMETRY, not style magic numbers: no theme
// token can say "how tall a caption band must be" or "how wide one monospace
// advance is". They live here, exported, so a value has one home and a stated
// reason (README §1/§4: a component stores no values; an ALGORITHM may — as long
// as the constant is NAMED and documented). The geometry modules import them; no
// styled template carries them inline.
export const RIBBON = {
	/** Band thickness of a labelled lane: a ~14px caption glyph must fit. */
	LabelThickness: 16,
	/** Band thickness of an unlabelled (red) lane. */
	RedThickness: 6,
	/** Hairline thickness of an unlabelled, gap-ended lane. */
	GapThickness: 4,
	/** Half of the thin inter-line gap tip (a 2px stub between rows). */
	GapHalf: 1,
	/** Approximate monospace advance (px) used to fit a caption to the corridor. */
	CharWidth: 6,
	/** Caption glyph size (px) in the SVG; paired with `CharWidth` when fitting. */
	CaptionFontSize: 10,
	/** Caption baseline inside its slot (a 10px glyph box is ~14px tall). */
	CaptionBaseline: 11,
	/** Descent (px) below the caption baseline in that ~14px glyph box. Together
	 *  with `CaptionBaseline` it centres the glyph box in its slot: the baseline
	 *  sits `(ascent − descent) / 2` below the slot's centre, so a caption is
	 *  centred in a TALL shared plateau instead of hugging its top edge. */
	CaptionDescent: 3,
	/** The waist plateau spans the middle 60% of the corridor (half = 30%). */
	PlateauHalf: 0.3,
	/** Fraction of each corridor edge zone a cubic approach run occupies. */
	RunFraction: 0.45,
	/** Row boxes within this many px of each other merge into one block. */
	Adjacent: 2,
	/** Minimum clearance (px) between two packed lanes in one corridor. */
	PackGap: 2,
	/** A labelled band never shrinks below this (a 10px glyph needs 14px). */
	LabeledFloor: 14,
	/** Any lane never shrinks below this. */
	Floor: 3,
	/** Absolute minimum a lane's band may shrink to when even the floors overflow
	 *  the board band (shrinking is the only escape valve; never below 0). */
	MinThickness: 2,
	/** Corridor stub (px) a one-column group-hint lane reaches toward a neighbour. */
	HintStub: 14,
	/** Gap (px) from a lone column to its virtual opposite column. */
	VirtualColumnGap: 14,
	/** Width (px) of that virtual opposite column. */
	VirtualColumnWidth: 28,
	/** Vertical nudge (px) that places a gap tip immediately beside a block row. */
	GapNudge: 1,
	/** A measured row taller than this (px) is real; a fold point is zero-height. */
	MinRowHeight: 0.5,
	/** Столько подряд идущих строк, не покрытых ни одной лентой коридора,
	 *  разделяют две стены (блока кода). Одна непокрытая строка внутри блока —
	 *  не разрыв. */
	WallGapRows: 2,
	/** Wall index of a grouping unit with no real row: it stands alone and owns
	 *  no wall band (never a real wall, never another unit's plateau). */
	NoWall: -1,
} as const;

// ── ROW / CONTROL GEOMETRY ─────────────────────────────────────────────────
//
// A row's plate width, checkbox size, tab stop and indent step are board CONTROL
// dimensions the theme contract has no semantic home for (README §4.4). They are
// fed to the styled components as transient props, never written inline.
export const ROW_METRICS = {
	/** The number gutter's width (px). */
	PlateWidth: 44,
	/** Inner padding (px) of a counter-badge pill. */
	CounterBadgePadding: 3,
	/** Line height (px) of the explanation note under a row. */
	ExplanationLineHeight: 14,
	/** Side (px) of the row-selection checkbox. */
	SelectSize: 13,
	/** Glyph size (px) inside the selection checkbox. */
	SelectFontSize: 9,
	/** Line height of the checkbox glyph (unitless). */
	SelectLineHeight: 1,
	/** Spaces per tab stop in the code line. */
	TabSize: 2,
	/** Horizontal indent (px) per nesting level. */
	IndentSize: 16,
	/** Width (px) of the selected-row bar on the plate. */
	SelectionBarWidth: 3,
} as const;

// ── BOARD ATOMS (chip / toolbar / legend) ──────────────────────────────────
//
// Control geometry for the small reusable atoms (README §4.4): pill padding,
// dots, strip gaps. Named and documented; passed as transient props.
export const ATOM = {
	ChipPadY: 1,
	ChipPadX: 9,
	ChipRadius: 999,
	ChipLineHeight: 16,
	BarGap: 6,
	BarPadY: 6,
	BarPadX: 8,
	LegendGap: 14,
	LegendPadY: 5,
	LegendPadX: 8,
	DotSize: 8,
	DotMargin: 5,
	/** Default Typography glyph size (px) when a caller passes no `$size`. */
	TypographySize: 11,
	/** Fade transition (ms) of the text-action button. */
	TextButtonFadeMs: 90,
} as const;
