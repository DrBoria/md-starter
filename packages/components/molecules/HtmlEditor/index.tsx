import React, { useState } from "react";
import dynamic from "next/dynamic";
import { ThemeProvider } from "styled-components";
import { Button } from "@md-code/components/button";
import { codeEditor } from "@md/styles";
import { CodeEditorContainer } from "./styles.js";

// Dynamic import for CodeEditor to avoid SSR issues
const CodeEditor = dynamic(() => import("@uiw/react-textarea-code-editor"), {
  ssr: false,
});

type THtmlEditorProps = {
  initialValue: string;
  fullHeight?: boolean;
} & (
    | {
      value?: string;
      setValue?: (newValue: string) => void;
      onSave?: never;
    }
    | {
      onSave: (value: string) => void;
      value?: never;
      setValue?: never;
    }
  );

const HtmlEditor = ({
  initialValue,
  onSave,
  fullHeight,
  value: externalValue,
  setValue: externalSetValue,
}: THtmlEditorProps) => {
  const [localValue, setLocalValue] = useState(initialValue || "");
  const [isPristine, setIsPristine] = useState(true);

  const value = externalValue ?? localValue;
  const setValue = externalSetValue ?? setLocalValue;

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    if (!externalSetValue) {
      setIsPristine(e.target.value === initialValue);
    }
  };

  const handleSave = () => {
    onSave?.(value);
    if (!externalSetValue) {
      setIsPristine(true);
    }
  };

  return (
    <>
      {/* The code surface is its own zone: a nested provider switches the
          whole subtree onto the codeEditor theme (README §2). The Save button
          stays outside — it is page UI, not code surface. */}
      <ThemeProvider theme={codeEditor}>
        <CodeEditorContainer $fullHeight={fullHeight}>
          <CodeEditor
            language="html"
            value={value}
            onChange={handleChange}
            style={{
              fontSize: codeEditor.font.sizes.small,
              lineHeight: "1.5",
              backgroundColor: "transparent",
              width: "max-content",
              fontFamily: codeEditor.font.family.text,
            }}
          />
        </CodeEditorContainer>
      </ThemeProvider>
      {!externalSetValue && (
        <Button
          text="Save changes"
          disabled={isPristine}
          onClick={handleSave}
        />
      )}
    </>
  );
};

export { HtmlEditor };
