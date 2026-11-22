import React from "react";

import { Container, StyledButton } from "./styles.js";

/**
 * The empty-state section for a missing entity list: it names what is missing
 * and, when an import handler is supplied, offers the CTA that starts it.
 */
const NotFoundSection: React.FC<{
  name: string;
  buttonText?: string;
  onClick?: () => void;
}> = ({ name, buttonText, onClick }) => (
  <Container>
    <b>No {name}s found.</b>
    {onClick && (
      <>
        <span className="mb-5">Import your {name} data to begin.</span>
        <StyledButton onClick={onClick}>{buttonText}</StyledButton>
      </>
    )}
  </Container>
);

export { NotFoundSection };
