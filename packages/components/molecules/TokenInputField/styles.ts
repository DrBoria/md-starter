import styled from "styled-components";

/**
 * The field group is a section surface: it carries the section fill, a border
 * drawn in the section content colour (README §4.1) and the theme radius. The
 * baseline viking fragment painted exactly this (fill + sectionContent border +
 * section padding); the glass fragment never applied because its `liquid-glass`
 * gate never matched the camelCase theme name, so both themes now render the
 * field as a proper section surface without a theme-name gate.
 */
export const FieldContainer = styled.fieldset`
  margin: 0 0 ${({ theme }) => theme.offsets.betweenElements};
  padding: ${({ theme }) => theme.offsets.elementContent};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.offsets.elementContent};
  background-color: ${({ theme }) => theme.colors.section};
  border: ${({ theme }) => theme.border.size} solid ${({ theme }) => theme.colors.sectionContent};
  border-radius: ${({ theme }) => theme.border.radius};
`;

/** A horizontal row aligning the input with its action button. */
export const FlexContainer = styled.div`
  display: flex;
  align-items: center;
`;

/** Field label: content on the section surface. */
export const FieldLabel = styled.label`
  font-weight: 500;
  margin-bottom: ${({ theme }) => theme.offsets.elementContent};
  color: ${({ theme }) => theme.colors.sectionContent};
`;

/** Helper text under the label: content on the section surface. */
export const FieldDescription = styled.div`
  font-size: ${({ theme }) => theme.font.sizes.small};
  color: ${({ theme }) => theme.colors.sectionContent};
  margin-bottom: ${({ theme }) => theme.offsets.elementContent};
`;
