import styled from "styled-components";

export interface FrameProps {
  $border: string;
}

/** The frame: a bordered, rounded surface on the zone's `section` colour. The
 *  border ink is resolved by the component and handed in, so a zone-chrome key
 *  (`status.edge`) is never read straight from a styled template. */
export const Frame = styled.div<FrameProps>`
  border: ${({ theme }) => theme.border.size} solid ${({ $border }) => $border};
  border-radius: ${({ theme }) => theme.border.radius};
  background: ${({ theme }) => theme.colors.section};
  overflow: hidden;
`;

export interface HeadProps {
  $bg: string;
  $text: string;
  $border: string;
}

/** The head caption: a status/neutral wash plus the theme's code text role. Its
 *  background, ink and hairline are resolved by the component. */
export const Head = styled.div<HeadProps>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.offsets.betweenElements};
  padding: ${({ theme }) => theme.offsets.elementContent};
  background: ${({ $bg }) => $bg};
  border-bottom: ${({ theme }) => theme.border.size} solid ${({ $border }) => $border};
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.small};
  color: ${({ $text }) => $text};
`;

/** The ✓/✗ glyph: the title weight of the theme in the tone's ink. */
export const Mark = styled.span<{ $color: string }>`
  font-weight: ${({ theme }) => theme.font.weight.title};
  color: ${({ $color }) => $color};
`;

/** The scrollable code body: monospace text role, a caller-bounded height and
 *  the caller's rhythm values (line-height, tab-size) as transient props. */
export const Body = styled.pre<{ $max: string; $tabSize: number; $lineHeight: string }>`
  margin: 0;
  padding: ${({ theme }) => theme.offsets.elementContent};
  overflow: auto;
  max-height: ${({ $max }) => $max};
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  line-height: ${({ $lineHeight }) => $lineHeight};
  tab-size: ${({ $tabSize }) => $tabSize};

  code {
    font-family: inherit;
    font-size: inherit;
    display: block;
  }
`;

export interface NoteProps {
  $color: string;
  $border: string;
}

/** The footer note: a dim ink above a dashed hairline, both resolved by the
 *  component. */
export const Note = styled.div<NoteProps>`
  padding: ${({ theme }) => theme.offsets.elementContent};
  font-size: ${({ theme }) => theme.font.sizes.small};
  color: ${({ $color }) => $color};
  border-top: ${({ theme }) => theme.border.size} dashed ${({ $border }) => $border};
`;
