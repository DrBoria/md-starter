import styled from "styled-components";

/** The field container: a column of label, description and control. */
export const FieldContainer = styled.fieldset`
  border: none;
  padding: 0;
  margin: 0 0 ${({ theme }) => theme.offsets.betweenElements};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.offsets.elementContent};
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
