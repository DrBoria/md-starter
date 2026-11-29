"use strict";

// A style TAG: the styled-components word for "this template's body is CSS".
//
// The CONTENT gate decides on its own for every template that has text — an SQL,
// JSON or prose body is not CSS whatever its tag is called, and a `css`-tagged
// sentence stays unread. But a style template may have NO text left to read:
// `css`${({ $x }) => ($x ? "width: 100%" : "")}`` substitutes to blanks, and a
// blank body gives a grammar nothing to recognise while being a stylesheet all the
// same (its declarations are inside the interpolation). For that case, and only
// for it, the tag is the answer.
//
// The list is the library's own spelling — `css`, `styled`/`styled.x`/`styled(x)`,
// `keyframes`, `createGlobalStyle`, `injectGlobal` — not a list of frameworks, and
// not a rule about names: no reader asks what a `css` template MEANS, only that a
// `css` template is a style block.

const STYLE_TAGS = new Set(["css", "styled", "keyframes", "createGlobalStyle", "injectGlobal"]);

// The library's root word a tag is spelled with: `styled.div` and `styled(Box)`
// and `css<Props>` are all their root.
const isStyleTag = (tag: string): boolean => STYLE_TAGS.has(tag.split(/[.(<\s]/)[0]);

export { isStyleTag };
