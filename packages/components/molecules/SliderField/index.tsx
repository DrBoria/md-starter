import React from "react";
import { MonoText } from "@md-code/components/mono-text";

import { FieldBox, RangeInput } from "./styles.js";

export interface SliderFieldProps {
	/** The id of the range input; the box is its `<label>`, so the caption names it. */
	id: string;
	/** The caption: any node the screen already styles (`SubtleText`, a token label). */
	label: React.ReactNode;
	/** A key of the zone's `colors.status` map; tints the track's accent. */
	status?: string;
	/** The current value, in `[min, max]`. */
	value: number;
	min: number;
	max: number;
	step: number;
	onChange: (value: number) => void;
	/** The printed value; defaults to the number itself. */
	valueLabel?: React.ReactNode;
}

/**
 * One captioned range input: the caption, the track and its printed value in a
 * single line. It owns the wiring a bare `<input type="range">` lacks — the
 * label/input association, the number the track emits and the text that prints
 * it — and nothing else: the caption node and the value text are the caller's
 * atoms, and the track's accent is the status pair of the nearest zone.
 */
export const SliderField = ({ id, label, status, value, min, max, step, onChange, valueLabel }: SliderFieldProps) => (
	<FieldBox htmlFor={id}>
		{label}
		<RangeInput
			id={id}
			type="range"
			min={min}
			max={max}
			step={step}
			value={value}
			$status={status}
			onChange={(event) => onChange(Number(event.target.value))}
		/>
		<MonoText $tone={value === min ? "dim" : "default"}>{valueLabel ?? value}</MonoText>
	</FieldBox>
);
