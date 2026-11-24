import type { FolderCountKind, FolderNode, ResolvedFinding } from './types.js';

/**
 * The by-folder tree, as pure functions.
 *
 * The screen is a VIEW: which folders exist, how much work is under each and
 * which findings a folder owns are facts, and facts are testable without a DOM.
 * Every helper here is framework-free — `index.tsx` only decides what to draw.
 */

/** Every node of the tree, pre-order (a folder before its children). */
export const flattenTree = (node: FolderNode, out: FolderNode[] = []): FolderNode[] => {
  out.push(node);
  for (const child of node.children) flattenTree(child, out);
  return out;
};

/**
 * The findings of a folder AND everything below it.
 *
 * A collapsed row counts the whole subtree (`counts.total`), so the list under
 * it must show the same subtree — otherwise a folder that only holds subfolders
 * lists nothing while claiming work inside.
 */
export const subtreeFindingIds = (node: FolderNode): string[] => {
  const out = [...node.findings];
  for (const child of node.children) out.push(...subtreeFindingIds(child));
  return out;
};

/**
 * The folders worth drawing: those with work in them (`counts.total > 0`),
 * optionally narrowed by a case-insensitive path filter.
 */
export const visibleFolders = (root: FolderNode, filter = ''): FolderNode[] => {
  const needle = filter.trim().toLowerCase();
  return flattenTree(root).filter(
    (node) => node.counts.total > 0 && (needle === '' || node.path.toLowerCase().includes(needle)),
  );
};

/** The folder to open: the requested one, else the first with work, else null. */
export const selectFolder = (visible: readonly FolderNode[], path?: string | null): FolderNode | null => {
  const requested = path ? visible.find((node) => node.path === path) : undefined;
  return requested ?? visible.find((node) => node.counts.total > 0) ?? null;
};

/** A folder's findings (its subtree), resolved against the caller's map. */
export const resolveFindings = (
  node: FolderNode,
  findingsById: ReadonlyMap<string, unknown>,
): ResolvedFinding[] => {
  const out: ResolvedFinding[] = [];
  for (const id of subtreeFindingIds(node)) {
    const finding = findingsById.get(id);
    // An id with no finding is a broken link, not a row: skip it (the caller's
    // map is the source, and a pruned finding must not resurrect as `undefined`).
    if (finding !== undefined) out.push({ id, finding });
  }
  return out;
};

/** The finding to focus: the requested id, else the first of the list. */
export const selectFinding = (
  findings: readonly ResolvedFinding[],
  id?: string | null,
): ResolvedFinding | null => findings.find((entry) => entry.id === id) ?? findings[0] ?? null;

/**
 * The count kinds to paint when the caller names none: every non-`total` key of
 * the ROOT counts (the union of the tree's kinds), labelled by its key.
 */
export const defaultCountKinds = (root: FolderNode): FolderCountKind[] =>
  Object.keys(root.counts)
    .filter((key) => key !== 'total')
    .map((key) => ({ key, label: key }));
