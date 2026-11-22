import React, { useEffect } from "react";
import Prism from "prismjs";
import styled, { ThemeProvider } from "styled-components";
import { codeEditor } from "@md/styles";

import "prism-themes/themes/prism-one-light.css";
import "prismjs/components/prism-json";

/**
 * The code surface: the section surface behind the highlighted code, with the
 * theme's text role for the code font. It is rendered inside the `codeEditor`
 * zone theme, so the text role resolves to monospace (README §5.5, §6) — the
 * contract has no separate `code` family.
 */
export const CodeBlock = styled.pre`
  margin: 0;
  background: ${({ theme }) => theme.colors.section};
  height: 100%;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: break-word;

  code {
    font-family: ${({ theme }) => theme.font.family.text};
    font-size: ${({ theme }) => theme.font.sizes.regular};
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    display: block;
    height: 100%;
  }
`;

/**
 * A read-only code preview: renders a string or an object as JSON with Prism
 * highlighting inside the `codeEditor` zone theme (like `HtmlEditor`), so the
 * code surface resolves monospace typography without any gate. Pass
 * `rawValue` (nothing renders when it is empty) and an optional `className`.
 */
export const CodePreview: React.FC<{ rawValue?: string | object; className?: string }> = ({ rawValue, className }) => {
  useEffect(() => {
    Prism.highlightAll();
  }, [rawValue]);

  if (!rawValue) return null;

  return (
    <ThemeProvider theme={codeEditor}>
      <CodeBlock className={className}>
        <code className="language-json">
          {typeof rawValue === "string" ? rawValue : JSON.stringify(rawValue, null, 2)}
        </code>
      </CodeBlock>
    </ThemeProvider>
  );
};
