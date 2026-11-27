import type { ReactElement } from "react";
import { useActions } from "./hooks/use-actions.js";
import type { ActionsArgs } from "./hooks/use-actions.js";
import { IconButton, TextButton } from "./styles.js";
import { useBoard } from "@md-code/sections/default/data-display/CodeDiff/board/provider.js";

/**
 * ONE action renderer for every entity. Two variants:
 *   • text  — a hidden label ABOVE the element, revealed on hover (VSCode lens)
 *   • icon  — a glyph INSIDE the element (WebStorm merge gutter / connector)
 * Applied identically to Row, Column and RibbonConnector.
 */

/** Control geometry knobs with no semantic theme home, fed as transient props
 *  (the `$rowHeight`/`$indent` pattern, README §4.4). */
const ICON_MIN_WIDTH = 18;
const CONTROL_HEIGHT = 16;
const ICON_PAD_X = 3;
const CONTROL_FONT_SIZE = 10;
const CONTROL_LINE_HEIGHT = 1;
const TEXT_SIZE = 16;

/** Reveal opacities for a text action (README §4.4: geometry/state with no
 *  semantic theme token is a JS constant fed as a transient prop). HIDDEN when
 *  the label should stay veil-hidden, VISIBLE when it reads at full strength —
 *  either under the pointer or while an actions-host is hovered. */
const REVEAL_HIDDEN = 0;
const REVEAL_VISIBLE = 1;

/** The renderer takes exactly the hook's contract — no second shape. */
export type ActionsProps = ActionsArgs;

/** Renders the visible actions for one entity/placement in the requested variant. */
export const Actions = ({ actions, entity, placement, params, emit }: ActionsProps): ReactElement | null => {
	const { visible, run, isDisabled } = useActions({ actions, entity, placement, params, emit });
	const { chrome } = useBoard();
	if (visible.length === 0) return null;
	return (
		<>
			{visible.map((action) => {
				const disabled = isDisabled(action);
				const hover = action.hover ?? action.placement === "above";
				if ((action.variant ?? (action.placement === "above" ? "text" : "icon")) === "text") {
					return (
						<TextButton
							key={action.id}
							type="button"
							$opacity={hover ? REVEAL_HIDDEN : REVEAL_VISIBLE}
							$revealed={REVEAL_VISIBLE}
							$size={TEXT_SIZE}
							$fontSize={CONTROL_FONT_SIZE}
							$lineHeight={CONTROL_LINE_HEIGHT}
							$edge={chrome.edge}
							$ink={chrome.dim}
							data-action={action.id}
							title={action.label}
							disabled={disabled}
							onClick={(e) => {
								e.stopPropagation();
								run(action);
							}}
						>
							{action.icon ?? action.label.slice(0, 1)}
							<span>{action.label}</span>
						</TextButton>
					);
				}
				return (
					<IconButton
						key={action.id}
						type="button"
						$minWidth={ICON_MIN_WIDTH}
						$height={CONTROL_HEIGHT}
						$padX={ICON_PAD_X}
						$fontSize={CONTROL_FONT_SIZE}
						$lineHeight={CONTROL_LINE_HEIGHT}
						$edge={chrome.edge}
						data-action={action.id}
						title={action.label}
						disabled={disabled}
						onClick={(e) => {
							e.stopPropagation();
							run(action);
						}}
					>
						{action.icon ?? action.label.slice(0, 1)}
					</IconButton>
				);
			})}
		</>
	);
};
