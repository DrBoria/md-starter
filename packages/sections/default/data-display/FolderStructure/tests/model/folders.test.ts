import { describe, expect, it } from 'vitest';
import {
  defaultCountKinds,
  flattenTree,
  resolveFindings,
  selectFinding,
  selectFolder,
  subtreeFindingIds,
  visibleFolders,
} from '@md-code/sections/default/data-display/FolderStructure/model.js';
import type { FolderNode } from '@md-code/sections/default/data-display/FolderStructure/types.js';

// A tiny synthetic tree: root → src → src/app → src/app/order, plus an empty
// folder. Non-application data, so the model is proven generic.
const node = (
  path: string,
  depth: number,
  counts: Partial<Record<string, number>>,
  findings: string[],
  children: FolderNode[] = [],
): FolderNode => ({
  path,
  name: path === '.' ? '(root)' : path.split('/').pop() ?? path,
  depth,
  counts: { total: 0, duplicate: 0, similar: 0, ...counts },
  findings,
  children,
});

const order = node('src/app/order', 3, { total: 2, duplicate: 1, similar: 1 }, ['f2', 'f3']);
const app = node('src/app', 2, { total: 2, duplicate: 1, similar: 1 }, [], [order]);
const src = node('src', 1, { total: 3, duplicate: 2, similar: 1 }, ['f1'], [app]);
const empty = node('src/empty', 2, { total: 0 }, [], []);
const root = node('.', 0, { total: 3, duplicate: 2, similar: 1 }, [], [src, empty]);

const findings = new Map<string, unknown>([
  ['f1', { id: 'f1', label: 'duplicate' }],
  ['f2', { id: 'f2', label: 'similar' }],
  ['f3', { id: 'f3', label: 'duplicate' }],
]);

describe('FolderStructure model — tree walking', () => {
  it('flattens the tree pre-order (a folder before its children)', () => {
    expect(flattenTree(root).map((n) => n.path)).toEqual([
      '.',
      'src',
      'src/app',
      'src/app/order',
      'src/empty',
    ]);
  });

  it('collects the findings of a subtree, parent first', () => {
    expect(subtreeFindingIds(src)).toEqual(['f1', 'f2', 'f3']);
    expect(subtreeFindingIds(order)).toEqual(['f2', 'f3']);
    expect(subtreeFindingIds(empty)).toEqual([]);
  });
});

describe('FolderStructure model — the visible list', () => {
  it('keeps only folders with work and drops empty ones', () => {
    // The report's own root folder carries the whole tree's total, so it is a
    // row like any other (the builder rolls every finding up to the root).
    expect(visibleFolders(root).map((n) => n.path)).toEqual(['.', 'src', 'src/app', 'src/app/order']);
  });

  it('narrows by a case-insensitive path filter', () => {
    expect(visibleFolders(root, 'ORDER').map((n) => n.path)).toEqual(['src/app/order']);
    expect(visibleFolders(root, 'nothing')).toEqual([]);
    // A blank filter is no filter.
    expect(visibleFolders(root, '   ').length).toBe(4);
  });
});

describe('FolderStructure model — selection', () => {
  it('opens the requested folder', () => {
    const visible = visibleFolders(root);
    expect(selectFolder(visible, 'src/app')?.path).toBe('src/app');
  });

  it('falls back to the first folder with work when the request is filtered out', () => {
    const visible = visibleFolders(root);
    expect(selectFolder(visible, 'gone')?.path).toBe('.');
    expect(selectFolder([], 'src')).toBeNull();
  });

  it('resolves a folder\'s findings and skips ids its map does not hold', () => {
    const resolved = resolveFindings(src, findings);
    expect(resolved.map((entry) => entry.id)).toEqual(['f1', 'f2', 'f3']);
    const partial = new Map([['f2', { id: 'f2' }]]);
    expect(resolveFindings(src, partial).map((entry) => entry.id)).toEqual(['f2']);
  });

  it('focuses the requested finding, else the first, else nothing', () => {
    const resolved = resolveFindings(src, findings);
    expect(selectFinding(resolved, 'f3')?.id).toBe('f3');
    expect(selectFinding(resolved, 'missing')?.id).toBe('f1');
    expect(selectFinding([], 'f1')).toBeNull();
  });
});

describe('FolderStructure model — count kinds', () => {
  it('defaults to every non-total key of the root', () => {
    expect(defaultCountKinds(root)).toEqual([
      { key: 'duplicate', label: 'duplicate' },
      { key: 'similar', label: 'similar' },
    ]);
  });
});
