import React from 'react';
import { Input } from "@md-code/components/input";
import { Toggle } from "@md-code/components/toggle";
import { SectionTitle } from "@md-code/components/typography";
import styled from "styled-components";

const ColorInput = styled.input`
  width: ${({ theme }) => theme.elements?.form?.minWidth};
`;

const PropertyContainer = styled.div`
  margin-bottom: ${({ theme }) => theme.offsets?.elementContent};
`;

const RenderInputs = ({ obj, keyPath, onChange, collapsedSections, onToggleSection }) => {
  if (!obj || typeof obj !== 'object') return null;

  return (
    <>
      {Object.entries(obj).map(([key, value]) => {
        const newKeyPath = [...keyPath, key];
        const keyPathStr = newKeyPath.join('.');
        const isCollapsible = typeof value === 'object' && value !== null;

        return (
          <PropertyContainer key={key}>
            {isCollapsible ? (
              <Toggle
                defaultState={false}
                title={`${key}`}
                setState={(isOpen) => {
                  if (isOpen) {
                    if (collapsedSections.has(keyPathStr)) onToggleSection(keyPathStr);
                  } else {
                    if (!collapsedSections.has(keyPathStr)) onToggleSection(keyPathStr);
                  }
                }}
              >
                {!collapsedSections.has(keyPathStr) && (
                  <RenderInputs
                    obj={value}
                    keyPath={newKeyPath}
                    onChange={onChange}
                    collapsedSections={collapsedSections}
                    onToggleSection={onToggleSection}
                  />
                )}
              </Toggle>
            ) : (
              <div>
                <SectionTitle>{`${key}: `}</SectionTitle>
                {typeof value === 'string' && value.startsWith('#') ? (
                  <ColorInput
                    type='color'
                    value={value}
                    onChange={(e) => onChange(newKeyPath, e.target.value)}
                  />
                ) : (
                  <Input
                    type='text'
                    value={value}
                    onChange={(e) => onChange(newKeyPath, e.target.value)}
                  />
                )}
              </div>
            )}
          </PropertyContainer>
        );
      })}
    </>
  );
};

export { RenderInputs };
