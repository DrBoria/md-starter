import type { ReactNode } from 'react';

/**
 * The counts rolled up for one folder: `total` plus one entry per finding KIND.
 *
 * The section never knows which kinds exist — it renders the keys it is asked
 * for (`FolderStructureProps.countKinds`) and reads the numbers from here. A
 * rule package adds a kind by adding a key, never by editing this section.
 */
export interface FolderCounts {
  /** Findings in this folder AND below it (the number a collapsed row shows). */
  readonly total: number;
  /** One entry per kind key the consumer reports (`duplicate`, `similar`, …). */
  readonly [kind: string]: number;
}

/**
 * One folder in the tree, as DATA.
 *
 * `findings` are the ids of the findings that live DIRECTLY in this folder (its
 * children own their own). The section never inspects a finding: it looks the
 * id up in the caller's map and hands the value back to the caller's slots.
 */
export interface FolderNode {
  /** The folder path — the node's identity and what a link carries. */
  readonly path: string;
  /** The last path segment, already humanised by the caller (`(root)`, `src`). */
  readonly name: string;
  /** Nesting level, 0 for the root (drives the tree indent). */
  readonly depth: number;
  readonly counts: FolderCounts;
  /** Ids of the findings whose own file sits in this folder. */
  readonly findings: readonly string[];
  readonly children: readonly FolderNode[];
}

/**
 * One count kind to show as a badge beside a folder name.
 *
 * `tone` is a key of the nearest theme's open `colors.status` map (README
 * §3.4) — the section resolves `background`/`content` from it and falls back to
 * the zone pair when the key is absent, so a consumer's vocabulary lives in its
 * theme, not here.
 */
export interface FolderCountKind {
  /** The key read from `FolderCounts` (`duplicate`, `similar`, …). */
  readonly key: string;
  /** The short label painted in the badge (`dup`, `sim`, …). */
  readonly label: string;
  /** Optional `colors.status` tone key of the nearest theme. */
  readonly tone?: string;
}

/** A finding id paired with the caller's own finding value for it. */
export interface ResolvedFinding {
  readonly id: string;
  readonly finding: unknown;
}

/**
 * Everything the section needs to draw the by-folder report.
 *
 * The section owns the LAYOUT (tree, filter, selection, the two panes) and
 * nothing about the vocabulary: the badges, the finding rows, the detail body
 * and every href come from the caller. Diff previews / decision strips are the
 * caller's `renderDetail` — the section does not know what a "decision" is.
 */
export interface FolderStructureProps {
  /** The whole tree, root first (children carry their own subtrees). */
  readonly root: FolderNode;
  /** Every finding, keyed by id. The section only reads through it. */
  readonly findingsById: ReadonlyMap<string, unknown>;
  /** The folder to open (a route param); falls back to the first with work. */
  readonly selectedFolder?: string | null;
  /** The finding to focus inside the open folder; falls back to the first. */
  readonly selectedFinding?: string | null;
  /** The badges to paint, in order. Omitted → every non-`total` key of the root. */
  readonly countKinds?: readonly FolderCountKind[];
  /** Href of a folder (the caller owns the router). */
  readonly hrefForFolder: (path: string) => string;
  /** Href of one finding inside a folder. */
  readonly hrefForFinding: (folder: string, findingId: string) => string;
  /** The body of one finding row (the section draws the link and its state). */
  readonly renderFinding?: (finding: unknown, active: boolean) => ReactNode;
  /** The body of the detail panel for the focused finding (diff / decision). */
  readonly renderDetail?: (finding: unknown) => ReactNode;
  /** The accent colour of a finding (the active row's rule, the panel stripe). */
  readonly accentOf?: (finding: unknown) => string | undefined;
  /** Max height of the bounded findings list (default `200px`). */
  readonly listMaxHeight?: string;
  /** Filter placeholder. */
  readonly filterPlaceholder?: string;
}
