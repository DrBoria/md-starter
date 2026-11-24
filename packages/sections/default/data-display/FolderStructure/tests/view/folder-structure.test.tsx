// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { baseTheme } from '@md/styles/themes';
import { FolderStructure } from '@md-code/sections/default/data-display/FolderStructure/index.js';
import type { FolderNode } from '@md-code/sections/default/data-display/FolderStructure/types.js';

// A synthetic by-folder dataset — no rule package, so the section is proven
// generic. `findingsById` values are opaque bags: the section never reads them.
const node = (
  path: string,
  depth: number,
  counts: Record<string, number>,
  findings: string[],
  children: FolderNode[] = [],
): FolderNode => ({
  path,
  name: path === '.' ? '(root)' : path.split('/').pop() ?? path,
  depth,
  counts: { total: 0, ...counts },
  findings,
  children,
});

const order = node('src/app/order', 3, { total: 2, duplicate: 1, similar: 1 }, ['f2', 'f3']);
const app = node('src/app', 2, { total: 2, duplicate: 1, similar: 1 }, [], [order]);
const src = node('src', 1, { total: 3, duplicate: 2, similar: 1 }, ['f1'], [app]);
const root = node('.', 0, { total: 3, duplicate: 2, similar: 1 }, [], [src]);

const findingsById = new Map<string, unknown>([
  ['f1', { title: 'one.ts' }],
  ['f2', { title: 'two.ts' }],
  ['f3', { title: 'three.ts' }],
]);

const renderSection = (over: Record<string, unknown> = {}): ReturnType<typeof render> =>
  render(
    <ThemeProvider theme={baseTheme}>
      <FolderStructure
        root={root}
        findingsById={findingsById}
        countKinds={[
          { key: 'duplicate', label: 'dup', tone: 'duplicate' },
          { key: 'similar', label: 'sim' },
        ]}
        hrefForFolder={(path) => `#/folders?folder=${path}`}
        hrefForFinding={(folder, id) => `#/folders?folder=${folder}&id=${id}`}
        renderFinding={(finding) => <span>row {(finding as { title: string }).title}</span>}
        renderDetail={(finding) => <p>detail {(finding as { title: string }).title}</p>}
        accentOf={() => '#ff6b6b'}
        {...over}
      />
    </ThemeProvider>,
  );

const folderRows = (): NodeListOf<HTMLAnchorElement> =>
  document.querySelectorAll('a[href^="#/folders?folder="]:not([href*="&id="])');
const findingRows = (): NodeListOf<HTMLAnchorElement> =>
  document.querySelectorAll('a[href^="#/folders?folder="][href*="&id="]');

describe('FolderStructure — tree', () => {
  it('draws one row per folder that has work, indented by depth', () => {
    renderSection();
    // The root folder carries the whole tree's total, so it is a row too.
    expect(folderRows().length).toBe(4);
    expect(screen.getByText('(root)')).toBeTruthy();
    expect(screen.getByText('src')).toBeTruthy();
    expect(screen.getByText('order')).toBeTruthy();
  });

  it('shows the count badges of the requested kinds and the total', () => {
    renderSection();
    expect(screen.getAllByText('2 dup').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1 sim').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3').length).toBeGreaterThan(0);
  });

  it('narrows the tree as the filter is typed', () => {
    renderSection();
    const input = screen.getByLabelText('Filter folders…');
    fireEvent.change(input, { target: { value: 'order' } });
    expect(folderRows().length).toBe(1);
  });

  it('says so when nothing matches', () => {
    renderSection();
    fireEvent.change(screen.getByLabelText('Filter folders…'), { target: { value: 'zzz' } });
    expect(screen.getByText('No folders.')).toBeTruthy();
  });
});

describe('FolderStructure — selection', () => {
  it('opens the first folder with work (the root) and lists its whole subtree', () => {
    renderSection();
    expect(screen.getByText('3 finding(s) in this folder and below')).toBeTruthy();
    expect(findingRows().length).toBe(3);
  });

  it('opens the requested folder and focuses the first finding', () => {
    renderSection({ selectedFolder: 'src/app/order' });
    expect(screen.getByText('2 finding(s) in this folder and below')).toBeTruthy();
    expect(screen.getByText('detail two.ts')).toBeTruthy();
  });

  it('focuses the requested finding', () => {
    renderSection({ selectedFolder: 'src/app/order', selectedFinding: 'f3' });
    expect(screen.getByText('detail three.ts')).toBeTruthy();
  });

  it('draws the detail panel through the caller\'s slot only', () => {
    renderSection({ renderDetail: undefined });
    expect(findingRows().length).toBe(3);
    expect(screen.queryByText(/detail/)).toBeNull();
  });
});

describe('FolderStructure — empty tree', () => {
  it('shows the empty folder state and the pick-a-folder panel', () => {
    const bare = node('.', 0, { total: 0 }, []);
    renderSection({ root: bare });
    expect(screen.getByText('No folders.')).toBeTruthy();
    expect(screen.getByText('Pick a folder.')).toBeTruthy();
  });
});
