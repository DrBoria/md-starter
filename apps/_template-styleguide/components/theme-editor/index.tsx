import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import tinycolor from 'tinycolor2';
import { Button } from "@md-code/components/button";
import { Tabs } from "@md-code/components/tabs";
import { ThemeProvider } from '@md-code/styles';
import { ThemeSelector } from './ThemeSelector';
import { PaletteGenerator } from './PaletteGenerator';
import { NewThemeCreator } from './NewThemeCreator';
import { RenderInputs } from './RenderInputs';

const Container = styled.div`
  padding: ${({ theme }) => theme.offsets?.section};
`;

const NewThemeContainer = styled.div`
  margin-top: ${({ theme }) => theme.offsets?.section};
  border-top: 1px solid ${({ theme }) => theme.colors?.sectionContent};
  padding-top: ${({ theme }) => theme.offsets?.section};
`;

const ThemeEditor = () => {
  const [theme, setTheme] = useState({ colors: {} });
  const [updatedTheme, setUpdatedTheme] = useState({ colors: {} });
  const [selectedColorTheme, setSelectedColorTheme] = useState(null);
  const [baseColor, setBaseColor] = useState('#ffffff');
  const [newThemeName, setNewThemeName] = useState('');
  const [collapsedSections, setCollapsedSections] = useState(new Set());
  const [palettes, setPalettes] = useState([]);

  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const response = await fetch('http://localhost:6063/themes');
        const data = await response.json();
        setTheme(data);
        setUpdatedTheme(data);
        if (data.colors && Object.keys(data.colors).length > 0) {
          setSelectedColorTheme(Object.keys(data.colors)[0]);
        }
      } catch (error) {
        console.error('Error fetching theme:', error);
      }
    };
    void fetchTheme();
  }, []);

  const handleInputChange = (section, keyPath, value) => {
    setUpdatedTheme((prev) => {
      const newTheme = JSON.parse(JSON.stringify(prev));
      let current = newTheme;

      // If we are in 'colors' section, we need to inject selectedColorTheme into the path
      const fullPath = section === 'colors'
        ? [section, selectedColorTheme, ...keyPath.slice(1)]
        : keyPath;

      for (let i = 0; i < fullPath.length - 1; i++) {
        if (!current[fullPath[i]]) current[fullPath[i]] = {};
        current = current[fullPath[i]];
      }
      current[fullPath[fullPath.length - 1]] = value;
      return newTheme;
    });
  };

  const toggleSection = (keyPathStr: string) => {
    setCollapsedSections((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(keyPathStr)) newSet.delete(keyPathStr);
      else newSet.add(keyPathStr);
      return newSet;
    });
  };

  const saveTheme = async () => {
    if (!selectedColorTheme || !theme?.colors || !updatedTheme?.colors) return;
    const original = theme.colors[selectedColorTheme];
    const updated = updatedTheme.colors[selectedColorTheme];
    if (!original || !updated) return;
    const changedValues = getChangedValues(original, updated);
    if (Object.keys(changedValues).length === 0) return;

    try {
      await fetch('http://localhost:6063/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ colors: { [selectedColorTheme]: changedValues } }),
      });
      alert('Theme successfully saved');
    } catch (error) {
      console.error('Error saving theme:', error);
      alert('Error saving theme');
    }
  };

  const getChangedValues = (original, updated) => {
    const changes = {};

    type ThemeDictionary = {
      [key: string]: string | number | ThemeDictionary;
    };

    const recurse = (orig: ThemeDictionary, upd: ThemeDictionary, path: string[] = []) => {
      Object.keys(upd).forEach((key) => {
        const currentPath = [...path, key];
        const origValue = orig[key];
        const updValue = upd[key];
        if (typeof origValue === 'object' && origValue !== null && typeof updValue === 'object' && updValue !== null) {
          recurse(origValue, updValue, currentPath);
        } else if (origValue !== updValue) {
          let target = changes;
          currentPath.forEach((p, index) => {
            if (index === currentPath.length - 1) {
              target[p] = updValue;
            } else {
              target[p] = target[p] || {};
              target = target[p];
            }
          });
        }
      });
    };
    recurse(original, updated);
    return changes;
  };

  const generatePalettes = () => {
    const color = tinycolor(baseColor);
    const baseHsl = color.toHsl();
    const isDark = baseHsl.l < 0.5;

    const palette1 = generatePalette1(color, baseHsl, isDark);
    const palette2 = generatePalette2(color, baseHsl, isDark);
    const palette3 = generatePalette3(color, baseHsl, isDark);

    setPalettes([palette1, palette2, palette3]);
  };

  const saveAsNewTheme = async (palette) => {
    if (!newThemeName) {
      alert('Please enter a name for the new theme');
      return;
    }

    const newThemeData = { ...palette };

    try {
      await fetch('http://localhost:6063/themes/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newThemeName, data: newThemeData }),
      });
      setTheme((prev) => ({
        ...prev,
        colors: {
          ...prev.colors,
          [newThemeName]: newThemeData,
        },
      }));
      setUpdatedTheme((prev) => ({
        ...prev,
        colors: {
          ...prev.colors,
          [newThemeName]: newThemeData,
        },
      }));
      setSelectedColorTheme(newThemeName);
      setNewThemeName('');
      setPalettes([]);
      alert('New theme successfully created');
    } catch (error) {
      console.error('Error creating new theme:', error);
      alert('Error creating new theme');
    }
  };

  const sections = React.useMemo(() => ['colors', 'offsets', 'border', 'elements', 'font', 'zIndexes'], []);
  const isLoaded = Object.keys(theme.colors).length > 0;

  const tabs = React.useMemo(() => {
    if (!selectedColorTheme) return [];
    return sections.map((section) => ({
      label: section.charAt(0).toUpperCase() + section.slice(1),
      content: (
        <>
          {section === 'colors' && (
            <ThemeSelector
              themes={Object.keys(theme.colors)}
              selectedTheme={selectedColorTheme}
              onSelect={setSelectedColorTheme}
            />
          )}
          <RenderInputs
            obj={section === 'colors' ? updatedTheme.colors[selectedColorTheme] : updatedTheme[section]}
            keyPath={[section]}
            onChange={(keyPath, value) => handleInputChange(section, keyPath, value)}
            collapsedSections={collapsedSections}
            onToggleSection={toggleSection}
          />
        </>
      ),
    }));
  }, [sections, theme.colors, selectedColorTheme, updatedTheme, collapsedSections, toggleSection]);

  return isLoaded ? (
    <Container>
      <ThemeProvider>
        <h2>Theme Editor</h2>
        {selectedColorTheme && (
          <Tabs tabs={tabs} />
        )}
        <NewThemeContainer>
          <h3>Create New Theme</h3>
          <PaletteGenerator
            baseColor={baseColor}
            onBaseColorChange={setBaseColor}
            onGenerate={generatePalettes}
          />
          <NewThemeCreator
            newThemeName={newThemeName}
            onNewThemeNameChange={setNewThemeName}
            onSave={saveAsNewTheme}
            palettes={palettes}
          />
        </NewThemeContainer>
        {selectedColorTheme && <Button onClick={saveTheme}>Save Changes</Button>}
      </ThemeProvider>
    </Container>
  ) : (
    <p>Loading...</p>
  );
};

// Palette generation functions (unchanged)
const generatePalette1 = (color, baseHsl, isDark) => {
  // Section is the base background color
  const section = color.toHexString();
  const isSectionDark = tinycolor(section).isDark();

  // SectionContent is the main text color, contrasting with section
  const sectionContentHsl = { ...baseHsl, l: isSectionDark ? 0.95 : 0.05 };
  const sectionContent = tinycolor(sectionContentHsl).toHexString();

  // Overlay: lighter than base if base is dark, darker if base is light
  const overlay = isDark ? tinycolor(section).darken(10).toHexString() : tinycolor(section).lighten(10).toHexString();
  const overlayActive = tinycolor(overlay).darken(5).toHexString();

  // Label as background, using sectionContent per spec (though adjusted for clarity)
  const labelBackground = sectionContent;
  const labelContent = generateTextColor(labelBackground);

  // Highlighted: complementary color for attention
  const highlighted = tinycolor(section).complement().toHexString();
  const highlightedContent = generateTextColor(highlighted);

  // Warning, Error, Success: 70% mix with target color for vibrancy
  const warningBackground = tinycolor.mix(color, tinycolor('yellow'), 70).toHexString();
  const errorBackground = tinycolor.mix(color, tinycolor('red'), 70).toHexString();
  const successBackground = tinycolor.mix(color, tinycolor('green'), 70).toHexString();

  const warningContent = generateTextColor(warningBackground);
  const errorContent = generateTextColor(errorBackground);
  const successContent = generateTextColor(successBackground);

  return {
    section,
    sectionContent,
    overlay,
    overlayActive,
    labelBackground,  // Renamed for clarity
    labelContent,       // Added per spec
    highlighted,
    highlightedContent,
    warningBackground,
    warningContent,
    errorBackground,
    errorContent,
    successBackground,
    successContent,
  };
};

const generatePalette2 = (color, baseHsl, isDark) => {
  const sectionContent = color.toHexString();
  const sectionHsl = { ...baseHsl, l: isDark ? 0.95 : 0.05 };
  const section = tinycolor(sectionHsl).toHexString();
  const isSectionDark = tinycolor(section).isDark();

  const overlay = isSectionDark ? tinycolor(section).lighten(10).toHexString() : tinycolor(section).darken(10).toHexString();
  const overlayActive = tinycolor(overlay).darken(5).toHexString();

  const labelBackground = sectionContent;
  const labelContent = generateTextColor(labelBackground);

  const highlighted = tinycolor(section).complement().toHexString();
  const highlightedContent = generateTextColor(highlighted);

  const warningBackground = tinycolor.mix(color, tinycolor('yellow'), 70).toHexString();
  const errorBackground = tinycolor.mix(color, tinycolor('red'), 70).toHexString();
  const successBackground = tinycolor.mix(color, tinycolor('green'), 70).toHexString();

  const warningContent = generateTextColor(warningBackground);
  const errorContent = generateTextColor(errorBackground);
  const successContent = generateTextColor(successBackground);

  return {
    section,
    sectionContent,
    overlay,
    overlayActive,
    labelBackground,
    labelContent,
    highlighted,
    highlightedContent,
    warningBackground,
    warningContent,
    errorBackground,
    errorContent,
    successBackground,
    successContent,
  };
};

const generatePalette3 = (color, baseHsl, isDark) => {
  const highlighted = color.toHexString();
  const sectionHsl = { ...baseHsl, l: isDark ? 0.95 : 0.05 };
  const section = tinycolor(sectionHsl).toHexString();
  const sectionContentHsl = { ...baseHsl, l: isDark ? 0.05 : 0.95 };
  const sectionContent = tinycolor(sectionContentHsl).toHexString();
  const isSectionDark = tinycolor(section).isDark();

  const overlay = isSectionDark ? tinycolor(section).lighten(10).toHexString() : tinycolor(section).darken(10).toHexString();
  const overlayActive = tinycolor(overlay).darken(5).toHexString();

  const labelBackground = sectionContent;
  const labelContent = generateTextColor(labelBackground);

  const highlightedContent = generateTextColor(highlighted);

  const warningBackground = tinycolor.mix(color, tinycolor('yellow'), 70).toHexString();
  const errorBackground = tinycolor.mix(color, tinycolor('red'), 70).toHexString();
  const successBackground = tinycolor.mix(color, tinycolor('green'), 70).toHexString();

  const warningContent = generateTextColor(warningBackground);
  const errorContent = generateTextColor(errorBackground);
  const successContent = generateTextColor(successBackground);

  return {
    section,
    sectionContent,
    overlay,
    overlayActive,
    labelBackground,
    labelContent,
    highlighted,
    highlightedContent,
    warningBackground,
    warningContent,
    errorBackground,
    errorContent,
    successBackground,
    successContent,
  };
};

const generateTextColor = (background) => {
  const bg = tinycolor(background);
  const bgHsl = bg.toHsl();
  const textLuminance = bg.getLuminance() > 0.5 ? 0.1 : 0.9;
  const textHsl = { ...bgHsl, l: textLuminance };
  return tinycolor(textHsl).toHexString();
};

export default ThemeEditor;
