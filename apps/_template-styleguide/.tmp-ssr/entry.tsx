// SSR identity probe (NEW side): Badge/Button from the built dist + per-theme
// status maps. Prints `CASE_KEY\t<raw style tags>`.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ServerStyleSheet, ThemeProvider } from 'styled-components';
import { Badge } from '@md-code/components/badge';
import { Button } from '@md-code/components/button';
import { vikingStatusTheme, liquidGlassStatusTheme } from '../components/theme-editor/demoStatusTheme';

const TONES = ['active', 'passive', 'negative', 'neutral', 'positive', 'warning', 'help'] as const;
const WEIGHTS = ['bold', 'hollow', 'outline', 'light', 'none', 'link'] as const;

const renderCase = (key: string, theme: unknown, element: React.ReactElement) => {
  const sheet = new ServerStyleSheet();
  try {
    renderToString(sheet.collectStyles(<ThemeProvider theme={theme}>{element}</ThemeProvider>));
    console.log(`${key}\t${sheet.getStyleTags()}`);
  } finally {
    sheet.seal();
  }
};

const SHARED_BADGE = ['approval', 'success', 'failed'];

for (const [themeName, theme, badgeStatuses] of [
  ['viking', vikingStatusTheme, SHARED_BADGE],
  ['liquidGlass', liquidGlassStatusTheme, [...SHARED_BADGE, 'ok', 'error', 'pending']],
] as const) {
  for (const status of badgeStatuses) {
    renderCase(`${themeName}:badge:${status}`, theme, <Badge $status={status}>{status}</Badge>);
  }
  for (const tone of TONES) {
    for (const weight of WEIGHTS) {
      renderCase(`${themeName}:button:${tone}:${weight}`, theme, <Button text={tone} tone={tone} weight={weight} />);
    }
  }
}
