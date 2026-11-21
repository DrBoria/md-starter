import styled from "styled-components";

/**
 * The disclosure row. It is NOT a surface/plate: no background, no texture and
 * no silhouette fill — the section behind it stays visible. Only the carved
 * bottom rule (sectionContent) separates one disclosure from the next; the
 * radius stays theme data so a rounded theme keeps its corners. This mirrors
 * the viking baseline, where the row was transparent and the rule was the only
 * paint.
 */
export const MainContainer = styled.div`
  border-bottom: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  border-radius: ${({ theme }) => theme.border.radius};
`;

/** The clickable header row; typography and hover come from theme roles. */
export const ToggleContent = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  padding: ${({ theme }) => theme.offsets.elementContent} 0;
  font-family: ${({ theme }) => theme.font.family.text};
  font-weight: ${({ theme }) => theme.font.weight.text};
  text-transform: ${({ theme }) => theme.font.transform.text};
  transition: color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &:hover {
    color: ${({ theme }) => theme.colors.highlighted};
    text-shadow: ${({ theme }) => theme.shadows.content};
  }
`;

/** Rotates the chevron when open; the motion rhythm is the theme's. */
export const ArrowContainer = styled.div<{ $rotated: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: ${({ theme }) => theme.colors.sectionContent};
  transform: ${(props) => (props.$rotated ? "rotate(180deg)" : "none")};
  transition: transform ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.inOut};
`;

/** The header title fills the row so the chevron stays at the far edge. */
export const Title = styled.span`
  width: 100%;
`;

/** Collapsible body: height/opacity animation, no theme paint of its own. */
export const ChildrensContainer = styled.div<{ $showContent: boolean }>`
  padding-left: ${({ theme }) => theme.offsets.elementContent};
  max-height: 0;
  ${({ $showContent, theme }) => $showContent && `max-height: calc(${theme.elements.form.height} * 6);`}
  opacity: ${({ $showContent }) => ($showContent ? 1 : 0)};
  overflow: hidden;
  transition: all ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.inOut};
`;
