"use strict";

// THE places panel of a report box: `+N more` on a box lists every place the
// entity may be met at, on the canvas itself, with a button to close it.

import React from "react";
import { useTheme } from "styled-components";

// What the section hands its slots: the placed node's display fields. Stated
// HERE because the section's own type entry is not resolvable through this
// package's `node` module resolution (its d.ts refers to internal subpaths), and
// an unresolved type would make every field read in the slots unsafe.
export type DrawnNode = { id: string; label: string; lines?: readonly string[] };

// The full list of an entity's places, ON the canvas: `+N more` opens it here.
export const PlacesList = ({ node, onClose }: { node: DrawnNode; onClose: () => void }): React.JSX.Element => {
	const theme = useTheme();
	return (
		<>
			<span style={{ color: theme.color.textFaint }}>
				{(node.lines ?? []).length + 1} places of {node.label}:
			</span>
			{[node.label, ...(node.lines ?? [])].map((place) => (
				<code key={place} style={{ color: theme.color.textDim }}>
					{place}
				</code>
			))}
			<button
				type="button"
				onClick={onClose}
				style={{
					marginLeft: "auto",
					background: "transparent",
					border: `1px solid ${theme.color.border}`,
					borderRadius: 6,
					color: theme.color.textDim,
					cursor: "pointer",
					padding: "1px 8px",
					font: "inherit",
				}}
			>
				close
			</button>
		</>
	);
};

// The section's `renderPlaces` slot, handed straight to the panel above.
export const placesPanelOf = (node: DrawnNode, close: () => void): React.JSX.Element => (
	<PlacesList node={node} onClose={close} />
);
