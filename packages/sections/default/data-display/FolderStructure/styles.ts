import styled from "styled-components";

/**
 * The by-folder report's styled pieces.
 *
 * Every template reads ONLY `@md` contract fields (README §6): entity pairs,
 * `border.*`, `font.*`, `offsets.*` and `elements.*`. The inks the contract has
 * no entity for (the hairline, the two caption greys, a finding's accent) are
 * resolved in `theme.ts` / by the caller and handed in as TRANSIENT props, so
 * no template ever reads an absent status key or a raw colour literal.
 *
 * Geometry: the left column is the contract's `elements.sidebar.width`, the
 * indent step is one `offsets.elementContent` per level, and the list's bound
 * comes from the caller (`listMaxHeight`) — no px literal is invented here.
 */

/** The two panes: a bounded folder list left, the open folder right. */
export const Layout = styled.div`
	display: grid;
	grid-template-columns: ${({ theme }) => theme.elements.sidebar.width} minmax(0, 1fr);
	gap: ${({ theme }) => theme.offsets.betweenElements};
	align-items: start;
	min-width: 0;

	@media (width <= 1000px) {
		grid-template-columns: minmax(0, 1fr);
	}
`;

/** A surface: the page's section pair, framed in the zone hairline. */
export const Panel = styled.section<{ $accent?: string }>`
	background: ${({ theme }) => theme.colors.section};
	color: ${({ theme }) => theme.colors.sectionContent};
	border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	padding: ${({ theme }) => theme.offsets.section};
	min-width: 0;
	max-width: 100%;
	${({ theme, $accent }) => ($accent ? `border-left: ${theme.border.size} solid ${$accent};` : "")}
`;

/** A panel head: title, badges and a trailing control on one wrapping baseline. */
export const PanelHead = styled.header`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	margin-bottom: ${({ theme }) => theme.offsets.betweenElements};
	min-width: 0;
`;

/** A panel heading; it takes the remaining width so a trailing control stays right. */
export const Title = styled.h2`
	font-family: ${({ theme }) => theme.font.family.title};
	font-weight: ${({ theme }) => theme.font.weight.title};
	font-size: ${({ theme }) => theme.font.sizes.large};
	margin: 0;
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
`;

/** Secondary text beside a title — a count or a hint. */
export const Subtle = styled.span<{ $ink: string }>`
	color: ${({ $ink }) => $ink};
	font-size: ${({ theme }) => theme.font.sizes.small};
`;

/** The filter input: the layer above the page, with the theme's focus state. */
export const SearchInput = styled.input`
	width: 100%;
	background: ${({ theme }) => theme.colors.overlay};
	border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	color: ${({ theme }) => theme.colors.sectionContent};
	padding: ${({ theme }) => theme.offsets.elementContent};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	outline: none;

	&:focus {
		${({ theme }) => theme.effects.interaction.focus}
	}
`;

/** One folder row: indented by depth, the accent surface when it is open. */
export const Node = styled.a<{ $depth: number; $active: boolean }>`
	display: block;
	padding: ${({ theme }) => `calc(${theme.offsets.elementContent} / 2) ${theme.offsets.elementContent}`};
	padding-left: ${({ theme, $depth }) => `calc(${theme.offsets.elementContent} * ${$depth + 1})`};
	border-radius: ${({ theme }) => theme.border.radius};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	color: ${({ theme }) => theme.colors.status?.accent?.content ?? theme.colors.sectionContent};
	background: ${({ theme, $active }) => ($active ? theme.colors.highlighted : "transparent")};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme, $active }) => ($active ? theme.colors.highlighted : "transparent")};

	&:hover {
		${({ theme }) => theme.effects.interaction.hover}
	}
`;

/** A folder's name and count badges on one baseline. */
export const NodeHead = styled.div`
	display: flex;
	align-items: baseline;
	gap: ${({ theme }) => theme.offsets.elementContent};
	min-width: 0;
`;

/** A folder name: a `<code>` so a path reads as a path (no contract field needed). */
export const Name = styled.code`
	font-size: ${({ theme }) => theme.font.sizes.small};
	overflow-wrap: anywhere;
`;

/** The wrapped strip of per-kind count badges beside a name. */
export const Counts = styled.span`
	display: flex;
	gap: ${({ theme }) => theme.offsets.elementContent};
	flex-wrap: wrap;
`;

/** One count badge: the tone's surface and ink, resolved by the caller's theme. */
export const CountBadge = styled.span<{ $bg: string; $ink: string }>`
	display: inline-flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.elementContent};
	padding: ${({ theme }) => `calc(${theme.offsets.elementContent} / 4) ${theme.offsets.elementContent}`};
	border-radius: ${({ theme }) => theme.border.radius};
	font-size: ${({ theme }) => theme.font.sizes.small};
	font-weight: ${({ theme }) => theme.font.weight.title};
	white-space: nowrap;
	max-width: 100%;
	color: ${({ $ink }) => $ink};
	background: ${({ $bg }) => $bg};
`;

/** One finding row; the left rule takes the finding's accent when focused. */
export const FindingLink = styled.a<{ $active: boolean; $color?: string; $ink: string; $dim: string }>`
	display: block;
	padding: ${({ theme }) => theme.offsets.elementContent};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	color: ${({ $active, $ink, $dim }) => ($active ? $ink : $dim)};
	background: ${({ theme, $active }) => ($active ? theme.colors.highlighted : "transparent")};
	border-left: ${({ theme }) => theme.border.size} solid
		${({ $active, $color }) => ($active ? ($color ?? "transparent") : "transparent")};

	&:hover {
		${({ theme }) => theme.effects.interaction.hover}
	}
`;

/** The bounded, scrolling list of a folder's findings. */
export const FindingList = styled.div<{ $max: string }>`
	max-height: ${({ $max }) => $max};
	overflow-y: auto;
`;

/** The right column: the open folder's list above the focused finding's detail. */
export const Stack = styled.div`
	display: flex;
	flex-direction: column;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	min-width: 0;
`;

/** A layout row of a details head's trailing controls. */
export const Row = styled.div`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.offsets.elementContent};
	min-width: 0;
`;

/** A centred placeholder when a list or a search has no rows. */
export const Empty = styled.p<{ $ink: string }>`
	padding: ${({ theme }) => theme.offsets.section} ${({ theme }) => theme.offsets.elementContent};
	margin: 0;
	text-align: center;
	color: ${({ $ink }) => $ink};
	font-size: ${({ theme }) => theme.font.sizes.regular};
`;
