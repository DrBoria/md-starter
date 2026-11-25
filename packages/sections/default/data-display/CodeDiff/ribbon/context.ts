import type { Column } from "@md-code/sections/default/data-display/CodeDiff/columns/types.js";
import type { Box } from "@md-code/sections/default/data-display/CodeDiff/rows/types.js";
import type { Ribbon } from "./types.js";
import type { AnchorLookup } from "@md-code/sections/default/data-display/CodeDiff/surface/types.js";
import type { RibbonColumnBox } from "./measure.js";
import type { ToneApi } from "./hooks/tone.js";
import type { GroupingMode } from "./grouping.js";

/**
 * THE one description of a painted backdrop: what is drawn (ribbons over
 * columns), where it is measured (column boxes + anchor lookup), how tall a
 * row is, and which chain/rows are hot. Every stage of the paint — measuring,
 * slot allocation, washes, hints, the SVG commit — reads this SAME context, so
 * no stage invents a second shape of the same facts.
 */
export interface RibbonContext {
	readonly ribbons: readonly Ribbon[];
	readonly columns: readonly Column[];
	readonly columnBoxes: readonly RibbonColumnBox[];
	readonly lookup: AnchorLookup;
	/** Every rendered ROW box (screen coordinates) — the board's true vertical
	 *  band. NOT the column pane (that is the whole scrollable area). */
	readonly rowBoxes: readonly Box[];
	readonly rowHeight: number;
	readonly tone: ToneApi;
	/** The focused chain's ribbon id (hover or pick), or null. */
	readonly hotRibbon: string | null;
	/** Row keys lit by a hovered group header (column::id). */
	readonly hotRows: ReadonlySet<string>;
	/** Which grouping strategy the slot packer uses (default "runs"). */
	readonly grouping?: GroupingMode;
}
