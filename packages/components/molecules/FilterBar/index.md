The filter block of a screen: one wrapping line per control group, the caption
first. It arranges and nothing else — a chip, a slider or a select decides its
own paint, and the bar only gives each line the zone's gap and lets it wrap on a
narrow panel.

## Props

| prop   | type                                     | meaning                              |
| ------ | ---------------------------------------- | ------------------------------------ |
| `rows` | `readonly { label: ReactNode; controls: ReactNode }[]` | the lines, top to bottom |

## Example

```jsx
import { FilterBar } from "@md-code/components/filter-bar";
import { Chip } from "@md-code/components/chip";
import { SliderField } from "@md-code/components/slider-field";
import { SubtleText } from "@md-code/components/subtle-text";

<FilterBar
	rows={[
		{
			label: <SubtleText>kind</SubtleText>,
			controls: (
				<>
					<Chip as="button" $active>
						all (12)
					</Chip>
					<Chip as="button" $status="danger">
						error (3)
					</Chip>
				</>
			),
		},
		{
			label: <SubtleText>group ≥</SubtleText>,
			controls: (
				<SliderField id="floor-style" label={<SubtleText>style</SubtleText>} value={0.3} min={0} max={1} step={0.05} onChange={() => {}} />
			),
		},
	]}
/>
```

## Tokens read

`offsets.betweenElements`.
