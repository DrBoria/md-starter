"use strict";

// The kind filter buttons: "all" plus one per action the entity declares. Pointing
// at one also ANSWERS with it: the canvas lights that kind's ribbons and says where
// they go (`onHover`), so the reader follows `typeImport` to its five boxes without
// clicking anything.

import React from "react";
import { Bar, KindButton } from "./styles";

const KindBar = ({
	kinds,
	kind,
	counts,
	total,
	colors,
	onKind,
	onHover,
}: {
	kinds: readonly string[];
	kind: string;
	counts: Map<string, number>;
	total: number;
	colors: Record<string, string>;
	onKind: (k: string) => void;
	onHover: (k: string | null) => void;
}): React.JSX.Element => (
	<Bar style={kinds.length ? undefined : { display: "none" }} onMouseLeave={() => onHover(null)}>
		<KindButton $active={kind === "all"} $color="#d7dee8" onClick={() => onKind("all")}>
			all {total}
		</KindButton>
		{kinds.map((k) => (
			<KindButton
				key={k}
				$active={kind === k}
				$color={colors[k]}
				onClick={() => onKind(k)}
				onMouseEnter={() => onHover(k)}
			>
				{k} {counts.get(k) ?? 0}
			</KindButton>
		))}
	</Bar>
);

export { KindBar };
