import styled from "styled-components";

import { Button } from "@md-code/components/button";

/** The empty-state CTA: the `@md` Button recoloured to the highlighted surface. */
export const StyledButton = styled(Button)`
  background-color: ${({ theme }) => theme.colors.highlighted};
  color: ${({ theme }) => theme.colors.highlightedContent};

  &:hover {
    background-color: ${({ theme }) => theme.colors.highlighted};
    color: ${({ theme }) => theme.colors.highlightedContent};
    text-decoration: underline;
  }
`;

/** The empty-state container: a centred column that fills most of the viewport. */
export const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.offsets.betweenElements};
  min-height: 50vh;
  justify-content: center;
`;
