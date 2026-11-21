import React from 'react';
import { Button } from "@md/components/button";
import { SectionTitle } from "@md/components/typography";

const PaletteGenerator = ({ baseColor, onBaseColorChange, onGenerate }) => (
  <div>
    <SectionTitle>Choose Base Color: </SectionTitle>
    <input type="color" value={baseColor} onChange={(e) => onBaseColorChange(e.target.value)} />
    <Button onClick={onGenerate}>Generate Palettes</Button>
  </div>
);

export { PaletteGenerator };
