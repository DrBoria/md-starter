import type { ReactElement } from "react";
import type { RowTextSpan } from "./types.js";
import { Paint } from "./styles.js";

/** The dumb text of a row: coloured spans + painted ranges. Decides nothing. */

/** Renders a row's spans, painting ranges with the range colour when marked. */
export function RowText({ spans, paint }: { spans: readonly RowTextSpan[]; paint?: string }): ReactElement {
	return (
		<>
			{spans.map((span, at) => {
				const ink = span.ink === undefined ? undefined : { color: span.ink };
				if (span.paint === true) {
					return (
						<Paint
							key={at}
							$strong={span.strong === true}
							{...(paint === undefined ? {} : { $paint: paint })}
							style={ink}
						>
							{span.text}
						</Paint>
					);
				}
				return (
					<span key={at} style={ink}>
						{span.text}
					</span>
				);
			})}
		</>
	);
}
