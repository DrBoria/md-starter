import React from 'react';
import { Toggle } from "@md-code/components/toggle";
import { Input } from "@md-code/components/input";
import { SectionTitle } from "@md-code/components/typography";
import styled from "styled-components";

const ColorInput = styled.input`
  width: ${({ theme }) => theme.elements?.form?.minWidth};
`;

const PropertyContainer = styled.div`
  margin-bottom: ${({ theme }) => theme.offsets?.elementContent};
`;

type ThemeDictionary = {
    [key: string]: string | number | ThemeDictionary;
};

const ThemePropertiesEditor = ({ theme, onChange, collapsedSections, onToggleSection }) => {
    const renderInputs = (obj: ThemeDictionary, keyPath: string[] = []) => {
        if (!obj || typeof obj !== "object") return null; // Guard against invalid input

        return Object.entries(obj).map(([key, value]) => {
            const newKeyPath = [...keyPath, key];
            const isCollapsible = typeof value === "object" && value !== null;

            return (
                <PropertyContainer key={key}>
                    {isCollapsible ? (
                        <Toggle
                            defaultState={false}
                            title={`${key}`}
                            setState={(isOpen) => {
                                if (isOpen) {
                                    if (collapsedSections.has(key)) onToggleSection(key);
                                } else {
                                    if (!collapsedSections.has(key)) onToggleSection(key);
                                }
                            }}
                        >
                            {!collapsedSections.has(key) && renderInputs(value, newKeyPath)}
                        </Toggle>
                    ) : (
                        <div>
                            <SectionTitle>{`${key}: `}</SectionTitle>
                            {typeof value === "string" && value.startsWith("#") ? (
                                <ColorInput
                                    type="color"
                                    value={value}
                                    onChange={(e) => onChange(newKeyPath, e.target.value)}
                                />
                            ) : (
                                <Input
                                    type="text"
                                    value={value}
                                    onChange={(e) => onChange(newKeyPath, e.target.value)}
                                />
                            )}
                        </div>
                    )}
                </PropertyContainer>
            );
        });
    };

    return (
        <form onSubmit={(e) => e.preventDefault()}>
            {theme ? renderInputs(theme) : <p>No theme data available</p>}
        </form>
    );
};

export { ThemePropertiesEditor };
