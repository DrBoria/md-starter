import React, { useState } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "styled-components";
import { Button } from "@md/components/button";
import { CodeEditorContainer } from "./styles";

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
  const theme = useTheme();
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
      <CodeEditorContainer $fullHeight={fullHeight}>
        <CodeEditor
          language="html"
          value={value}
          onChange={handleChange}
          style={{
            fontSize: theme.font.sizes.small,
            lineHeight: "1.5",
            backgroundColor: "transparent",
            width: "max-content",
            fontFamily: theme.font.family.code,
          }}
        />
      </CodeEditorContainer>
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
