import type { ReactElement } from "react";
import styled from "styled-components";
import { useActions } from "./hooks/use-actions.js";
import type { ActionsArgs } from "./hooks/use-actions.js";

/**
 * ONE action renderer for every entity. Two variants:
 *   • text  — a hidden label ABOVE the element, revealed on hover (VSCode lens)
 *   • icon  — a glyph INSIDE the element (WebStorm merge gutter / connector)
 * Applied identically to Row, Column and RibbonConnector.
 */

const IconButton = styled.button`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 18px;
	height: 16px;
	padding: 0 3px;
	border: 1px solid ${(p) => p.theme.edge};
	border-radius: 3px;
	background: ${(p) => p.theme.panel};
	color: ${(p) => p.theme.text};
	font: 10px/1 ${(p) => p.theme.mono};
	cursor: pointer;
	&:hover { background: ${(p) => p.theme.edge}; }
	&:disabled { opacity: 0.4; cursor: default; }
`;

const TextButton = styled.button<{ $hover: boolean }>`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 16px;
	height: 16px;
	padding: 0;
	border: 0;
	border-radius: 3px;
	background: transparent;
	color: ${(p) => p.theme.dim};
	font: 10px/1 ${(p) => p.theme.mono};
	cursor: pointer;
	opacity: ${(p) => (p.$hover ? 0 : 1)};
	transition: opacity 90ms ease;
	/* The label is tooltip-only: a wide text chip in the gutter would spill
	   over the code it is supposed to leave alone. */
	& > span { display: none; }
	&:hover { color: ${(p) => p.theme.text}; background: ${(p) => p.theme.edge}; }
	[data-actions-host]:hover & { opacity: 1; }
	&:disabled { opacity: 0.3; cursor: default; }
`;

/** The renderer takes exactly the hook's contract — no second shape. */
export type ActionsProps = ActionsArgs;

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
