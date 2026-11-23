import React, { useMemo } from "react";
import type { ReactNode } from "react";
import { useTheme } from "styled-components";
import type { DefaultTheme } from "styled-components";
import type { StatusKeyOf } from "@md/styles";
import { defaultHighlight } from "./highlight.js";
import { Body, Frame, Head, Mark, Note } from "./styles.js";

/**
 * One matched line range, RELATIVE to the snippet's first line (`from`/`to` are
 * 0-based offsets into the lines the caller passed). `why` titles the tinted
 * lines; when omitted it reads "matched".
 */
export interface CodeViewMatch {
  from: number;
  to: number;
  why?: string;
}

/** A consumer-supplied highlighter: `(code, lang) => html`. */
export type CodeHighlight = (code: string, lang: string) => string;

export interface CodeViewProps<TTheme extends DefaultTheme = DefaultTheme> {
  /** The head caption. The head renders only when this is set (like CodePanel). */
  title?: ReactNode;
  /**
   * Pre-highlighted HTML. WINS over `code`/`highlight` when provided, so a
   * consumer that owns its grammar (the FA report's highlight.js) keeps full
   * control of the code markup.
   */
  html?: string;
  /** Raw source. Highlighted via `highlight`, else the default Prism highlighter. */
  code?: string;
  /** Language id passed to the highlighter (default `typescript`). */
  lang?: string;
  /** Optional highlighter; absent → the library's default Prism highlighter. */
  highlight?: CodeHighlight;
  /**
   * Any key of the current theme's `colors.status` map (README §3.4/§3.4 zone
   * chrome). Drives the ✓/✗ framing via that status pair.
   */
  tone?: StatusKeyOf<TTheme>;
  /** A footer note under the code body. */
  note?: ReactNode;
  /** CSS `max-height` of the scrollable code body (default `320px`). */
  max?: string;
  /** An extra slot rendered after the note (badges, actions). */
  mark?: ReactNode;
  /** Line ranges to tint and title, relative to the snippet's first line. */
  matched?: readonly CodeViewMatch[] | null;
}

/** The presentation glyph for a tone; only `bad`/`good` get one. */
const glyphFor = (tone: string | undefined): string | null =>
  tone === "bad" ? "✗" : tone === "good" ? "✓" : null;

/** Wraps one highlighted line in the matched span when a range covers it. */
const wrapMatchedLine = (line: string, index: number, matched: readonly CodeViewMatch[]): string => {
  const hit = matched.find((range) => index >= range.from && index <= range.to);
  if (!hit) return line;
  const why = String(hit.why ?? "matched").replace(/"/g, "&quot;");
  return `<span class="md-codeview-matched" title="${why}">${line}</span>`;
};

/**
 * The shared code-display surface (README §5.5/§6): a framed, optionally titled
 * snippet with a scrollable monospace body, an optional note and mark slot, and
 * tinted matched lines.
 *
 * It reads the NEAREST theme — it nests no provider of its own — so its colours
 * follow the zone it is placed in (a dark report zone stays dark). Render it
 * inside a code zone (`codeEditor` for light standalone use, a report's
 * `codeBoard`) for the monospace text role; the palette otherwise comes from
 * the surrounding theme.
 */
export const CodeView = <TTheme extends DefaultTheme = DefaultTheme>({
  title,
  html,
  code,
  lang = "typescript",
  highlight,
  tone,
  note,
  max = "320px",
  mark,
  matched = null,
}: CodeViewProps<TTheme>): React.JSX.Element => {
  // `useTheme` is untyped-generic in this styled-components version; the
  // nearest theme is the caller's `TTheme` (a `DefaultTheme` subtype).
  const theme = useTheme() as TTheme;

  const tonePair = tone ? theme.colors.status?.[tone] : undefined;
  const edge = theme.colors.status?.edge?.background ?? theme.colors.sectionContent;
  const dim = theme.colors.status?.dim?.content ?? theme.colors.sectionContent;
  const neutralHeadBg = `color-mix(in srgb, ${theme.colors.sectionContent} 3%, transparent)`;
  const tint = `color-mix(in srgb, ${theme.colors.highlighted} 14%, transparent)`;
  const pad = theme.offsets.elementContent;

  const border = tonePair?.background ?? edge;
  const headBg = tonePair?.background ?? neutralHeadBg;
  const headText = tonePair?.content ?? dim;
  const markColor = tonePair?.content ?? theme.colors.highlighted;

  const bodyHtml = useMemo(() => {
    const source = html ?? (code != null ? (highlight ?? defaultHighlight)(code, lang) : "");
    if (!matched?.length) return source;
    // Highlighted spans never cross a newline for the grammars in use, so
    // splitting on `\n` keeps each line's markup intact and lets a matched line
    // be wrapped in one tint span (the CodePanel mechanism, renamed).
    return source
      .split("\n")
      .map((line, index) => wrapMatchedLine(line, index, matched))
      .join("\n");
  }, [html, code, highlight, lang, matched]);

  // The matched tint is a class the injected HTML carries with it, so its rule
  // is a plain computed CSS string (not a styled template) — no lint surface.
  const matchedCss = `.md-codeview-matched{display:inline-block;min-width:100%;background:${tint};box-shadow:inset 3px 0 0 ${theme.colors.highlighted};margin:0 calc(-1 * ${pad});padding:0 ${pad} 0 calc(${pad} - 3px);}`;

  const glyph = tone ? glyphFor(tone) : null;

  return (
    <Frame $border={border}>
      {title != null ? (
        <Head $bg={headBg} $text={headText} $border={edge}>
          {glyph ? <Mark $color={markColor}>{glyph}</Mark> : null}
          <span>{title}</span>
        </Head>
      ) : null}
      <Body $max={max} $tabSize={2} $lineHeight="1.55">
        {matched?.length ? <style>{matchedCss}</style> : null}
        <code dangerouslySetInnerHTML={{ __html: bodyHtml }} />
      </Body>
      {note ? (
        <Note $color={dim} $border={edge}>
          {note}
        </Note>
      ) : null}
      {mark}
    </Frame>
  );
};
