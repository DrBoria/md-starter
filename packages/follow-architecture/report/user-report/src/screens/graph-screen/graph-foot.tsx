"use strict";

// THE two sentences under the canvas: why nothing is drawn, when nothing is, and
// how to read an arrow — the legend that makes a faint dashed line say "declared,
// never seen" instead of "a bug".

import React from "react";
import { Empty, Subtle } from "@md-code/follow-architecture/report/user-report/src/components/ui";

// Never a bare "0 · 0" over an empty rectangle: with nothing to draw, say why.
const nothingText = (name: string, relations: number, kind: string): string =>
	relations
		? `No ${kind} relation touches ${name} in this scan — clear the filter to see all ${relations}.`
		: `No relation touches ${name} in this scan: nothing it declares is read, called or imported by another entity, and the architecture declares no rule for it either.`;

const LEGEND =
	"an arrow points from the code that does the thing to the code it does it to: “left ──import──▶ right” = left imports right. The number is how many places the scan saw doing it (a red arrow counts the refusals); a faint dashed arrow is declared by the config but never seen in this scan — hover for the exact sentence and its file:line";

const GraphFoot = ({
	name,
	relations,
	kind,
	drawn,
}: {
	name: string;
	relations: number;
	kind: string;
	drawn: number;
}): React.JSX.Element => (
	<>
		{drawn === 0 ? <Empty>{nothingText(name, relations, kind)}</Empty> : null}
		<Subtle style={{ display: "block", marginTop: 8 }}>{LEGEND}</Subtle>
	</>
);

export { GraphFoot };
