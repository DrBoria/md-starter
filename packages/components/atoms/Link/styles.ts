import styled, { css } from "styled-components";
import Link from "next/link";

/*
 * The resting underline: a dotted rule in a 25% mix of the content colour, the
 * same muted-border derivation Phase 4a established for controls (README §5.1
 * has no legacy disabled colour to read, so the mute is derived). It is the
 * closest legal form of the dead `liquid-glass` design, which asked for a
 * dotted bottom rule at rest that turns solid on hover.
 */
const dottedRule = css`
  border-bottom: ${({ theme }) => theme.border.size} dotted
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
`;

/**
 * A navigation link. Glyphs must read the section CONTENT token at rest
 * (proper-naming, README §3.1); the accent is legal only in the hover STATE
 * (README §4.3), where the theme also supplies its content shadow — viking's
 * accent glow. The master viking styles painted the link accent at rest; that
 * cannot be expressed legally, so only the hover keeps the accent (documented
 * deviation). The viking rune after-decoration has no contract field and is
 * omitted rather than hardcoded.
 */
export const LinkStyled = styled(Link)`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-weight: ${({ theme }) => theme.font.weight.text};
  text-decoration: none;
  ${dottedRule}
  border-radius: ${({ theme }) => theme.border.radius};
  transition:
    color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard},
    border-color ${({ theme }) => theme.animation.speed.fast} ${({ theme }) => theme.animation.easing.standard};

  &:hover {
    color: ${({ theme }) => theme.colors.highlighted};
    border-bottom-style: solid;
    text-shadow: ${({ theme }) => theme.shadows.content};
  }
`;

/**
 * The link used inline inside forms. It shares the section pair at rest and
 * the accent only on hover (proper-naming), and keeps the smaller typographic
 * size the form controls use.
 */
export const LinkInForm = styled(Link)`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-weight: ${({ theme }) => theme.font.weight.text};
  font-size: ${({ theme }) => theme.font.sizes.small};
  text-decoration: none;

  &:hover {
    color: ${({ theme }) => theme.colors.highlighted};
    text-decoration: underline;
  }
`;
