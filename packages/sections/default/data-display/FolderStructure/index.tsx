import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useTheme } from 'styled-components';
import {
  defaultCountKinds,
  resolveFindings,
  selectFinding,
  selectFolder,
  visibleFolders,
} from './model.js';
import { chromeOf, toneOf } from './theme.js';
import {
  CountBadge,
  Counts,
  Empty,
  FindingLink,
  FindingList,
  Layout,
  Name,
  Node,
  NodeHead,
  Panel,
  PanelHead,
  SearchInput,
  Stack,
  Subtle,
  Title,
} from './styles.js';
import type { FolderCountKind, FolderStructureProps } from './types.js';

/**
 * `FolderStructure` — the report organised BY FOLDER, as a generic section.
 *
 * A verdict is a fact about a folder before it is a fact about a file: the team
 * that owns `src/app/order` fixes what is in it. The tree carries the counts of
 * every kind of finding BELOW each folder, so a collapsed row already says how
 * much work is inside; opening a folder lists its findings, each with the
 * caller's own row and detail slots inside it.
 *
 * The section owns the LAYOUT and the SELECTION; it knows no rule package. The
 * caller hands in the data (`root`, `findingsById`), the vocabulary
 * (`countKinds` → `colors.status` tones) and every package-specific piece as a
 * slot (`renderFinding`, `renderDetail`, `accentOf`, the two hrefs). A
 * consumer adds a rule language by adding data — no edit here.
 *
 * It reads the NEAREST `@md` theme (it forces no zone): nest your own
 * `ThemeProvider` around it.
 */
export const FolderStructure = (props: FolderStructureProps): ReactElement => {
  const {
    root,
    findingsById,
    selectedFolder,
    selectedFinding,
    countKinds,
    hrefForFolder,
    hrefForFinding,
    renderFinding,
    renderDetail,
    accentOf,
    listMaxHeight = '200px',
    filterPlaceholder = 'Filter folders…',
  } = props;

  const theme = useTheme();
  const chrome = useMemo(() => chromeOf(theme), [theme]);
  const kinds = useMemo<readonly FolderCountKind[]>(() => countKinds ?? defaultCountKinds(root), [countKinds, root]);
  const badges = useMemo(() => kinds.map((kind) => ({ ...kind, ...toneOf(theme, kind.tone) })), [kinds, theme]);

  const [filter, setFilter] = useState('');
  const all = useMemo(() => visibleFolders(root), [root]);
  const visible = useMemo(() => visibleFolders(root, filter), [root, filter]);
  const selected = selectFolder(visible, selectedFolder);
  const findings = selected ? resolveFindings(selected, findingsById) : [];
  const focused = selectFinding(findings, selectedFinding);

  return (
    <Layout>
      <Panel>
        <PanelHead>
          <Title>Folders</Title>
          <Subtle $ink={chrome.faint}>{all.length} folder(s)</Subtle>
        </PanelHead>
        <SearchInput
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={filterPlaceholder}
          aria-label={filterPlaceholder}
        />
        <div style={{ marginTop: theme.offsets.elementContent }}>
          {visible.length === 0 ? (
            <Empty $ink={chrome.faint}>No folders.</Empty>
          ) : (
            visible.map((node) => (
              <Node
                key={node.path}
                href={hrefForFolder(node.path)}
                $depth={node.depth}
                $active={selected !== null && selected.path === node.path}
              >
                <NodeHead>
                  <Name>{node.name}</Name>
                  <Counts>
                    {badges.map((badge) =>
                      (node.counts[badge.key] ?? 0) > 0 ? (
                        <CountBadge key={badge.key} $bg={badge.background} $ink={badge.content}>
                          {node.counts[badge.key]} {badge.label}
                        </CountBadge>
                      ) : null,
                    )}
                    <CountBadge $bg={theme.colors.overlay} $ink={theme.colors.sectionContent}>
                      {node.counts.total}
                    </CountBadge>
                  </Counts>
                </NodeHead>
              </Node>
            ))
          )}
        </div>
      </Panel>
      <Stack>
        {selected ? (
          <>
            <Panel>
              <PanelHead>
                <Title>{selected.path}</Title>
                <Subtle $ink={chrome.faint}>{selected.counts.total} finding(s) in this folder and below</Subtle>
              </PanelHead>
              <FindingList $max={listMaxHeight}>
                {findings.map((entry) => {
                  const active = focused !== null && focused.id === entry.id;
                  return (
                    <FindingLink
                      key={entry.id}
                      href={hrefForFinding(selected.path, entry.id)}
                      $active={active}
                      $color={accentOf?.(entry.finding)}
                      $ink={theme.colors.sectionContent}
                      $dim={chrome.dim}
                    >
                      {renderFinding?.(entry.finding, active)}
                    </FindingLink>
                  );
                })}
              </FindingList>
            </Panel>
            {focused && renderDetail ? (
              <Panel $accent={accentOf?.(focused.finding)}>{renderDetail(focused.finding)}</Panel>
            ) : null}
          </>
        ) : (
          <Panel>
            <Empty $ink={chrome.faint}>Pick a folder.</Empty>
          </Panel>
        )}
      </Stack>
    </Layout>
  );
};

export default FolderStructure;

// The pure tree helpers and the data contract travel with the section: a
// consumer that wants its own layout reuses the same facts, and the tree it
// builds is documented by one set of types.
export {
  defaultCountKinds,
  flattenTree,
  resolveFindings,
  selectFinding,
  selectFolder,
  subtreeFindingIds,
  visibleFolders,
} from './model.js';
export type {
  FolderCountKind,
  FolderCounts,
  FolderNode,
  FolderStructureProps,
  ResolvedFinding,
} from './types.js';
