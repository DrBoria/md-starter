import React from "react";

import { ChipBox } from "./styles";

type ChipCommonProps = {
	/**
	 * A key of the zone's `colors.status` map; the chip reads that pair's
	 * background as its tint, its content as the label ink and its paint as the
	 * ring (README §3.4). The legal keys belong to the zone theme.
	 */
	$status?: string;
	/** Keep the label on one line even inside a wrapping row. */
	$nowrap?: boolean;
	/** The chosen pill of a filter row: the highlighted pair, whatever `$status` says. */
	$active?: boolean;
};

/**
 * The chip as text: a label inside a sentence, a cell or a row.
 */
export type ChipSpanProps = ChipCommonProps &
	React.HTMLAttributes<HTMLSpanElement> & {
		as?: "span";
	};

/**
 * The chip as a control: a filter that is one of a set, so it is a `<button>`
 * and takes every button attribute (a click, a disabled key, a name).
 */
export type ChipButtonProps = ChipCommonProps &
	React.ButtonHTMLAttributes<HTMLButtonElement> & {
		as: "button";
	};

export type ChipProps = ChipSpanProps | ChipButtonProps;

/**
 * A compact inline pill naming a short fact — a kind, a severity, a count — or
 * a filter that toggles. It is the same idea as `molecules/Badge` at a different
 * weight: the badge is a tag with the zone's inner padding, the chip is a pill
 * that sits inside a sentence or a table cell, so it is its own atom rather than
 * a flag on the badge (README §3.2: one name per shape, not one name for two
 * shapes). `as="button"` is the same shape as a control: the state it shows is
 * `$active` (the highlighted pair), never a colour of its own.
 */
export const Chip = (props: ChipProps) => {
	if (props.as === "button") {
		const { as, $status, $nowrap, $active, ...buttonProps } = props;
		return (
			<ChipBox as={as} type="button" $interactive $status={$status} $nowrap={$nowrap} $active={$active} {...buttonProps} />
		);
	}

	const { as, $status, $nowrap, $active, ...spanProps } = props;
	return <ChipBox as={as} $status={$status} $nowrap={$nowrap} $active={$active} {...spanProps} />;
};
