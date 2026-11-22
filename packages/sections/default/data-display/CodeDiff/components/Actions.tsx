import type { ReactElement } from "react";
import { useActions } from "./hooks/use-actions.js";
import type { ActionsArgs } from "./hooks/use-actions.js";
import { IconButton, TextButton } from "./styles.js";

/**
 * ONE action renderer for every entity. Two variants:
 *   • text  — a hidden label ABOVE the element, revealed on hover (VSCode lens)
 *   • icon  — a glyph INSIDE the element (WebStorm merge gutter / connector)
 * Applied identically to Row, Column and RibbonConnector.
 */

/** The renderer takes exactly the hook's contract — no second shape. */
export type ActionsProps = ActionsArgs;

/** Renders the visible actions for one entity/placement in the requested variant. */
export const Actions = ({ actions, entity, placement, params, emit }: ActionsProps): ReactElement | null => {
	const { visible, run, isDisabled } = useActions({ actions, entity, placement, params, emit });
	if (visible.length === 0) return null;
	return (
		<>
			{visible.map((action) => {
				const disabled = isDisabled(action);
				const hover = action.hover ?? action.placement === "above";
				if ((action.variant ?? (action.placement === "above" ? "text" : "icon")) === "text") {
					return (
						<TextButton key={action.id} type="button" $hover={hover} data-action={action.id} title={action.label} disabled={disabled} onClick={(e) => { e.stopPropagation(); run(action); }}>
							{action.icon ?? action.label.slice(0, 1)}
							<span>{action.label}</span>
						</TextButton>
					);
				}
				return (
					<IconButton key={action.id} type="button" data-action={action.id} title={action.label} disabled={disabled} onClick={(e) => { e.stopPropagation(); run(action); }}>
						{action.icon ?? action.label.slice(0, 1)}
					</IconButton>
				);
			})}
		</>
	);
};
