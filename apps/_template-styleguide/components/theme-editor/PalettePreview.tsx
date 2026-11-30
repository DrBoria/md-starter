import React from 'react';
import { BasicSection } from "@md-code/components/containers";
import { Button } from "@md-code/components/button";
import { SectionTitle, SubTitle } from "@md-code/components/typography";
import { Switch } from "@md-code/components/switch";
import { Tabs } from "@md-code/components/tabs";
import { TokenInputField } from "@md-code/components/token-input-field";

const PalettePreview = ({ palette: _palette }: { palette: unknown }) => (
    <BasicSection>
        <SectionTitle>Preview</SectionTitle>
        <Tabs
            tabs={[
                {
                    label: 'Buttons',
                    content: (
                        <>
                            <SubTitle $offsetBottom>Sub Title</SubTitle>
                            <Button text="Positive" tone="positive" />
                            <Button text="Warning" tone="warning" />
                            <Button text="Negative" tone="negative" />
                        </>
                    ),
                },
                {
                    label: 'Form Elements',
                    content: (
                        <>
                            <TokenInputField
                                field={{ label: 'API Token', path: 'apiToken', description: 'Enter your API Token' }}
                                value="secret-token-123"
                                onChange={(value) => console.log('Token changed:', value)}
                            />
                            <Switch
                                checked={false}
                                onChange={(checked) => console.log('Switch toggled:', checked)}
                            />
                        </>
                    ),
                },
            ]}
        />
    </BasicSection>
);

export { PalettePreview };
