import styled from "styled-components";

/**
 * A horizontal rule between sections: one complete border-size tall, painted in
 * a muted 25% mix of the section content colour (the Phase 4a muted rule — the
 * legacy `disabled` grey and `overlayActive` layer are gone, README §5.1) and
 * spaced by the section rhythm. The baseline's viking gradient plus diamond
 * decoration had no contract field (it was a per-theme fragment), so the rule
 * is now one shared muted line for every theme (documented deviation).
 */
export const Separator = styled.div`
  width: 100%;
  height: 0;
  border-top: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  margin: ${({ theme }) => theme.offsets.section} 0;
`;
