"use strict";

// The entity dashboard's remaining own styles: the ONE layout block the design
// system has no atom for (a detected fact's fixed name column beside its value),
// the one-line boundary arrows (acting chip → glyph → target chips), and their
// chips. Cards, typography, quotes and code blocks are the design system's own
// (`Surface`, `Stack`, `MonoText`, `PlainText`, `CodeView`) — not restated here.

import styled from "styled-components";

// One detected fact: a fixed name column (a query path is long and must not
// squeeze the value) and the value taking the rest of the card. Pure layout —
// no colour, no size — so it reads the zone theme like every atom does.
const FactRow = styled.div`
	display: grid;
	grid-template-columns: 260px minmax(0, 1fr);
	gap: ${(p) => p.theme.offsets.betweenElements};
`;

// One boundary, ONE line, never painting outside the card: every part is
// shrinkable and every chip ellipsizes its text (the full text is in its title).
const Arrow = styled.div`
	display: flex;
	flex-wrap: nowrap;
	align-items: center;
	gap: 7px;
	font-family: ${(p) => p.theme.font.mono};
	font-size: 12px;
	min-width: 0;
	max-width: 100%;

	/* The acting side is NOT shrunk: a short name is always readable, a long
	   list of entities is capped at 45% and ellipsized. */
	& > span:first-child {
		flex: 0 0 auto;
		min-width: 0;
		max-width: 45%;
	}
`;

// The arrow and its target travel together as flex items (no extra box).
const Link = styled.span`
	display: contents;
`;

const ArrowGlyph = styled.span`
	flex: none;
	white-space: nowrap;
	color: ${(p) => p.theme.color.textDim};
`;

// The right side may carry several chips: one line, each ellipsizing on its own.
const Targets = styled.span`
	display: flex;
	flex-wrap: nowrap;
	align-items: center;
	gap: 5px;
	flex: 1 1 auto;
	min-width: 0;
`;

const Chip = styled.span<{ $c: string }>`
	border: 1px solid ${(p) => `${p.$c}66`};
	background: ${(p) => `${p.$c}1a`};
	color: ${(p) => p.$c};
	border-radius: 6px;
	padding: 1px 7px;
	/* One line, ellipsized: a chip never wraps and never overflows the row. */
	min-width: 0;
	max-width: 100%;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	box-sizing: border-box;
`;

export { FactRow, Arrow, Link, ArrowGlyph, Targets, Chip };
