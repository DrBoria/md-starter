One captioned range input: the caption, the track and its printed value on one
row. It owns the wiring a bare `<input type="range">` lacks — the label/input
association, the number the track emits and the text that prints it — and
nothing else: the caption is the caller's node, the printed value is
`atoms/MonoText` (dim while the value sits at `min`), the track takes the room
the two leave over (`flex: 1 1 auto`, `min-width: 0`), and its accent is the
status pair of the nearest zone, or the zone's highlight when it has none.

## Props

| prop          | type            | meaning                                                    |
| ------------- | --------------- | ---------------------------------------------------------- |
| `id`          | `string`        | the input's id; the box is its `<label>`                    |
| `label`       | `ReactNode`     | the caption node                                            |
| `status`      | `string`        | a key of the zone's `colors.status` map; tints the accent   |
| `value`       | `number`        | the current value                                          |
| `min`, `max`  | `number`        | the track's ends                                            |
| `step`        | `number`        | the step between values                                     |
| `onChange`    | `(value: number) => void` | called with the number the track emits            |
| `valueLabel`  | `ReactNode`     | what the value prints as; defaults to the number itself     |

## Example

```jsx
import { SliderField } from "@md-code/components/slider-field";
import { SubtleText } from "@md-code/components/subtle-text";

<SliderField
	id="floor-style"
	label={<SubtleText>style</SubtleText>}
	status="warn"
	value={0.3}
	min={0}
	max={1}
	step={0.05}
	onChange={(value) => setFloor(value)}
	valueLabel={(0.3).toFixed(2)}
/>
```

## Tokens read

`colors.status[*].content`, `colors.highlighted`, `colors.status.dim.content`,
`colors.sectionContent`, `offsets.elementContent`.
