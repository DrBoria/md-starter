"use strict";

// SEMANTIC member links — WHAT corresponds, never WHERE the characters are.
//
// The model decides which token on the left is the same as which on the right
// (a shared event, a shared prop, a shared ARIA attribute, the root tag, the
// component name). It hands these to code-diff as `MemberLink`s; code-diff
// locates the names in the rows and computes the marks and twins. No character
// range is computed here — that is the view's job.
//
// Each signal highlights a DIFFERENT part of the component, so the tabs are not
// the same picture:
//
//   structure   the root tag (and the matched chain's tags)
//   behavior    the shared event handler names (onClick…)
//   a11y        the shared ARIA attributes / test ids
//   framework   the shared props and child-component names
//   name        the component names themselves

import { wordOf } from "./word";
import { tagAffinity } from "@md-code/component-uniqueness/normalize/dom.js";
import { pctLabel } from "@md-code/component-uniqueness/evidence.js";
import { stringSimilarity } from "@md-code/utils/similarity/type-similarity";
import { offsetAfterKey } from "@md-code/utils/text";

// THE COLOR MODEL: a correspondence is a duplicate (red) at ANY percent — the
// label carries the COMPUTED degree when partial; a member on ONE side only is
// 100% unique (green), drawn as a stub lane with its absent end null. The caption
// rule is generic TEXT (`pieceWord`), never a table of fact kinds.

// One link per row of a set model. A shared token is red (100% — the token IS
// the same on both sides); a token on one side only keeps ONLY its own end, so
// resolveLanes draws a green stub with the inter-line continuation.
const setLinks = (model, kind, label) => {
	if (!model || !model.rows) return [];
	const links = [];
	for (const row of model.rows) {
		const shared = row.shared === true;
		links.push({
			connectionId: `same:${kind}:${row.name}`,
			label,
			tone: shared ? "same" : "differs",
			leftColumn: "0",
			rightColumn: "1",
			left: row.left ? { name: row.left.name, key: row.name } : null,
			right: row.right ? { name: row.right.name, key: row.name } : null,
		});
	}

	return links;
};

// The root tags correspond as containers at their tag affinity (div ≡ section
// = 75%): a partial duplicate, red with that percent. A tag on one side only is
// a green stub.
const structureLinks = (model) => {
	if (!model || !model.rows) return [];
	const word = wordOf("root tags", 1);
	const links = [];
	for (const row of model.rows) {
		if (!row.left && !row.right) continue;
		const shared = row.shared === true;
		const degree = shared ? tagAffinity(row.left?.name, row.right?.name) : 0;
		links.push({
			connectionId: `same:structure:${row.name}`,
			label: shared ? pctLabel(word, degree) : word,
			tone: shared ? "same" : "differs",
			leftColumn: "0",
			rightColumn: "1",
			left: row.left ? { name: row.left.name, key: row.name } : null,
			right: row.right ? { name: row.right.name, key: row.name } : null,
		});
	}

	return links;
};

const behaviorLinks = (model, left, right) => {
	if (!model || !model.rows) return [];
	const label = wordOf("events", model?.sharedCount ?? 0);
	const links = [];
	for (const row of model.rows) {
		// Anchor on the handler as it is WRITTEN in each side's source — `onClick`
		// (React), `(click)` (Angular), `@click` (Vue) or `onclick` (plain HTML) —
		// so the ribbon underlines the actual action, not a bare event name that
		// never appears in the code. An event on one side only keeps ONLY its own
		// end (a green stub).
		const shared = row.shared === true;
		const leftName = handlerNameOf(left, row.name) ?? row.name;
		const rightName = handlerNameOf(right, row.name) ?? row.name;
		links.push({
			connectionId: `same:behavior:${row.name}`,
			label,
			tone: shared ? "same" : "differs",
			leftColumn: "0",
			rightColumn: "1",
			left: row.left ? { name: leftName, key: row.name } : null,
			right: row.right ? { name: rightName, key: row.name } : null,
		});
	}

	return links;
};

// The attribute name a side writes for an event, read from its own source lines.
// React `onClick`, Angular `(click)`, Vue `@click`/`v-on:click`, plain `onclick`.
const handlerNameOf = (side, event) => {
	const lines = side?.lines ?? [];
	const camel = `on${event[0]?.toUpperCase()}${event.slice(1)}`;
	const candidates = [camel, `(${event})`, `@${event}`, `v-on:${event}`, `on${event}`];
	for (const line of lines) {
		for (const name of candidates) {
			if (String(line).includes(name)) return name;
		}
	}

	return null;
};

// ── WHERE A WRITTEN ATTRIBUTE AND ITS VALUE SIT ─────────────────────────────
//
// An ARIA token is `name:value` (`role:button`, `aria-label:Close`). The source
// writes them as an attribute (`aria-label="Close"`), so the NAME range is the
// attribute word and the VALUE range is the text inside its quotes.
const spanStart = (span) => Number(span?.startLine ?? 1);
const escapeRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const attributeRanges = (attr, span) => {
	if (!span?.lines || !attr) return null;
	const pattern = new RegExp(`(?<![\\w-])${escapeRe(attr)}(?![\\w-])`);
	for (let i = 0; i < span.lines.length; i += 1) {
		const line = span.lines[i] ?? "";
		const hit = pattern.exec(line);
		if (!hit) continue;
		const name = { line: spanStart(span) + i, from: hit.index, to: hit.index + attr.length };
		let at = name.to;
		while (/\s/.test(line[at] ?? "")) at += 1;
		if (line[at] !== "=") return { name, value: null };
		at += 1;
		while (/\s/.test(line[at] ?? "")) at += 1;
		const quote = line[at] ?? "";
		if (quote === '"' || quote === "'" || quote === "`") {
			const close = line.indexOf(quote, at + 1);
			const to = close < 0 ? line.length : close;

			return { name, value: { line: name.line, from: at + 1, to } };
		}
		const end = (() => {
			let cursor = at;
			while (cursor < line.length && !/[\s>]/.test(line[cursor] ?? "")) cursor += 1;

			return cursor;
		})();

		return { name, value: end > at ? { line: name.line, from: at, to: end } : null };
	}

	return null;
};

// A11Y: one attribute-NAME ribbon and one VALUE ribbon, anchored separately.
// Attributes pair by their NAME (role ↔ role), so a differing value is a
// partial correspondence of the SAME attribute (its own percent), not a phantom
// unique member.
const a11yLinks = (model, leftSpan, rightSpan) => {
	if (!model || !model.rows) return [];
	const nameWord = wordOf("a11y attributes", 1);
	const valueWord = wordOf("a11y values", 1);
	const entriesOf = (side) => {
		const map = new Map();
		for (const row of model.rows) {
			const token = String(row.name);
			const attr = token.split(":")[0];
			const value = token.includes(":") ? token.slice(token.indexOf(":") + 1) : "";
			const at = row[side];
			if (!at) continue;
			const list = map.get(attr) ?? [];
			list.push(value);
			map.set(attr, list);
		}

		return map;
	};
	const left = entriesOf("left");
	const right = entriesOf("right");
	const attrs = [...new Set([...left.keys(), ...right.keys()])];
	const links = [];
	for (const attr of attrs) {
		const leftValues = left.get(attr) ?? [];
		const rightValues = right.get(attr) ?? [];
		const width = Math.max(leftValues.length, rightValues.length);
		for (let index = 0; index < width; index += 1) {
			const hasLeft = index < leftValues.length;
			const hasRight = index < rightValues.length;
			const leftValue = hasLeft ? leftValues[index] : "";
			const rightValue = hasRight ? rightValues[index] : "";
			const both = hasLeft && hasRight;
			const suffix = width > 1 ? `:${index + 1}` : "";
			const leftRange = hasLeft ? attributeRanges(attr, leftSpan) : null;
			const rightRange = hasRight ? attributeRanges(attr, rightSpan) : null;
			links.push({
				connectionId: `same:a11y:${attr}${suffix}`,
				label: both ? pctLabel(nameWord, stringSimilarity(attr, attr)) : nameWord,
				tone: both ? "same" : "differs",
				leftColumn: "0",
				rightColumn: "1",
				left: hasLeft
					? {
							name: attr,
							key: attr,
							...(leftRange ? { line: leftRange.name.line, from: leftRange.name.from, to: leftRange.name.to } : {}),
						}
					: null,
				right: hasRight
					? {
							name: attr,
							key: attr,
							...(rightRange ? { line: rightRange.name.line, from: rightRange.name.from, to: rightRange.name.to } : {}),
						}
					: null,
			});
			if (!hasLeft || !hasRight) continue;
			const hasValue = leftValue !== "" || rightValue !== "";
			if (!hasValue) continue;
			const valueDegree = stringSimilarity(leftValue, rightValue);
			const leftValueRange = leftRange?.value ?? null;
			const rightValueRange = rightRange?.value ?? null;
			links.push({
				connectionId: `same:a11y-value:${attr}${suffix}`,
				label: pctLabel(valueWord, valueDegree),
				tone: "same",
				leftColumn: "0",
				rightColumn: "1",
				left: {
					name: leftValue,
					key: `${attr}${suffix}`,
					...(leftValueRange ? { line: leftValueRange.line, from: leftValueRange.from, to: leftValueRange.to } : {}),
				},
				right: {
					name: rightValue,
					key: `${attr}${suffix}`,
					...(rightValueRange
						? { line: rightValueRange.line, from: rightValueRange.from, to: rightValueRange.to }
						: {}),
				},
			});
		}
	}

	return links;
};

// The prop's written range inside a JSX usage's opening tag. The parser reports
// the OPENING TAG line, so the attribute lives on that line or the next few
// (a multi-line tag). Search stops when the tag closes (`>`).
const propRange = (component, prop, usageLine, span) => {
	if (!span?.lines || usageLine == null || !prop) return null;
	const start = Number(usageLine) - spanStart(span);
	if (!Number.isFinite(start) || start < 0 || start >= span.lines.length) return null;
	const pattern = new RegExp(`(?<![\\w$-])${escapeRe(prop)}(?![\\w$])`);
	for (let i = start; i < span.lines.length && i <= start + 40; i += 1) {
		const line = span.lines[i] ?? "";
		const hit = pattern.exec(line);
		if (hit) return { line: spanStart(span) + i, from: hit.index, to: hit.index + prop.length };
		const close = line.indexOf(">", Math.max(0, line.indexOf("<") + 1));
		if (close >= 0) return null;
	}

	return null;
};

// The FRAMEWORK links: one per matched component USAGE (the component NAME both
// sides render) plus one PER PASSED PROP the decision scored — shared props in
// red at their own degree, a prop on one side only as a green stub. Each ribbon
// anchors on its own written range in the JSX, never on the usage line alone.
const frameworkLinks = (model, leftSpan, rightSpan) => {
	if (!model || !model.rows) return [];
	const usageWord = wordOf("component usage", 1);
	const propWord = wordOf("passed props", 1);
	const links = [];
	for (const row of model.rows) {
		if (!row.left && !row.right) continue;
		const shared = row.shared === true;
		links.push({
			connectionId: `same:framework:${row.name}:${row.left?.line ?? ""}:${row.right?.line ?? ""}`,
			label: shared ? pctLabel(usageWord, stringSimilarity(row.name, row.name)) : usageWord,
			tone: shared ? "same" : "differs",
			leftColumn: "0",
			rightColumn: "1",
			left: row.left ? { name: row.name, key: row.name, line: row.left.line ?? undefined } : null,
			right: row.right ? { name: row.name, key: row.name, line: row.right.line ?? undefined } : null,
		});
		if (!shared) continue;
		const leftProps = row.leftProps ?? [];
		const rightProps = row.rightProps ?? [];
		const props = [...new Set([...leftProps, ...rightProps])];
		for (const prop of props) {
			const inLeft = leftProps.includes(prop);
			const inRight = rightProps.includes(prop);
			const both = inLeft && inRight;
			const leftRange = inLeft ? propRange(row.name, prop, row.left.line, leftSpan) : null;
			const rightRange = inRight ? propRange(row.name, prop, row.right.line, rightSpan) : null;
			links.push({
				connectionId: `same:framework-prop:${row.name}:${prop}:${row.left?.line ?? ""}:${row.right?.line ?? ""}`,
				label: both ? pctLabel(propWord, stringSimilarity(prop, prop)) : propWord,
				tone: both ? "same" : "differs",
				leftColumn: "0",
				rightColumn: "1",
				left: inLeft
					? {
							name: prop,
							key: prop,
							...(leftRange
								? { line: leftRange.line, from: leftRange.from, to: leftRange.to }
								: row.left?.line != null
									? { line: row.left.line }
									: {}),
						}
					: null,
				right: inRight
					? {
							name: prop,
							key: prop,
							...(rightRange
								? { line: rightRange.line, from: rightRange.from, to: rightRange.to }
								: row.right?.line != null
									? { line: row.right.line }
									: {}),
						}
					: null,
			});
		}
	}

	return links;
};

const nameLinks = (model) => {
	if (!model || !model.rows || !model.hasEvidence) return [];
	const row = model.rows[0];
	if (!row?.left || !row?.right) return [];

	return [
		{
			connectionId: "same:name",
			label: pctLabel("component names", model.score ?? 0),
			tone: "same",
			leftColumn: "0",
			rightColumn: "1",
			left: { name: row.left.name },
			right: { name: row.right.name },
		},
	];
};

// The written range of a CSS property's KEY (the name before its colon).
const keyRange = (prop, span) => {
	if (!span?.lines || !prop) return null;
	for (let i = 0; i < span.lines.length; i += 1) {
		const line = span.lines[i] ?? "";
		const colon = offsetAfterKey(prop, line);
		if (colon === null) continue;
		const at = line.lastIndexOf(prop, colon);
		if (at < 0) continue;

		return { line: spanStart(span) + i, from: at, to: at + prop.length };
	}

	return null;
};

// The written range of a CSS property's VALUE (the text after its colon). The
// first colon whose value matches the row's value wins, so two declarations of
// the same property on different nodes do not cross-anchor.
const styleValueRange = (prop, valueText, span) => {
	if (!span?.lines || !prop) return null;
	const target = String(valueText ?? "")
		.trim()
		.toLowerCase();
	let fallback = null;
	for (let i = 0; i < span.lines.length; i += 1) {
		const line = span.lines[i] ?? "";
		const colon = offsetAfterKey(prop, line);
		if (colon === null) continue;
		let from = colon;
		while (/\s/.test(line[from] ?? "")) from += 1;
		const quote = /["'`]/.test(line[from] ?? "") ? line[from] : "";
		if (quote) from += 1;
		let to = from;
		if (quote) {
			const close = line.indexOf(quote, from);
			to = close < 0 ? line.length : close;
		} else {
			while (to < line.length && !/[\s,;}\)]/.test(line[to] ?? "")) to += 1;
		}
		if (to <= from) continue;
		const range = { line: spanStart(span) + i, from, to };
		if (fallback === null) fallback = range;
		if (target && line.slice(from, to).toLowerCase() === target) return range;
	}

	return fallback;
};

// The STYLES links: one NAME ribbon (degree = the property names' similarity)
// and one VALUE ribbon per shared property (degree = the values' similarity),
// anchored separately on the property name and the value both sides. A property
// on one side only is a green stub on its name.
const stylesLinks = (model, leftSpan, rightSpan) => {
	if (!model || !model.rows) return [];
	const nameWord = wordOf("style properties", 1);
	const valueWord = wordOf("style values", 1);
	const links = [];
	for (const row of model.rows) {
		if (!row.left && !row.right) continue;
		const shared = row.shared === true;
		const prop = String(row.prop ?? row.name);
		const leftKey = row.left ? keyRange(prop, leftSpan) : null;
		const rightKey = row.right ? keyRange(prop, rightSpan) : null;
		links.push({
			connectionId: `same:styles:${row.tag}:${prop}`,
			label: shared ? pctLabel(nameWord, stringSimilarity(prop, prop)) : nameWord,
			tone: shared ? "same" : "differs",
			leftColumn: "0",
			rightColumn: "1",
			left: row.left
				? {
						name: prop,
						key: `${row.tag}:${prop}`,
						...(leftKey ? { line: leftKey.line, from: leftKey.from, to: leftKey.to } : {}),
					}
				: null,
			right: row.right
				? {
						name: prop,
						key: `${row.tag}:${prop}`,
						...(rightKey ? { line: rightKey.line, from: rightKey.from, to: rightKey.to } : {}),
					}
				: null,
		});
		if (!shared) continue;
		const leftValue = row.left?.value ?? "";
		const rightValue = row.right?.value ?? "";
		const leftValueRange = styleValueRange(prop, leftValue, leftSpan);
		const rightValueRange = styleValueRange(prop, rightValue, rightSpan);
		links.push({
			connectionId: `same:styles-value:${row.tag}:${prop}`,
			label: pctLabel(valueWord, stringSimilarity(leftValue, rightValue)),
			tone: "same",
			leftColumn: "0",
			rightColumn: "1",
			left: {
				name: String(leftValue),
				key: `${row.tag}:${prop}:value`,
				...(leftValueRange ? { line: leftValueRange.line, from: leftValueRange.from, to: leftValueRange.to } : {}),
			},
			right: {
				name: String(rightValue),
				key: `${row.tag}:${prop}:value`,
				...(rightValueRange ? { line: rightValueRange.line, from: rightValueRange.from, to: rightValueRange.to } : {}),
			},
		});
	}

	return links;
};

// All links per signal, keyed by the SIGNAL the tab selects.
const linksBySignal = (analysis, left, right) => ({
	structure: structureLinks(analysis.structure),
	styles: stylesLinks(analysis.styles, left, right),
	behavior: behaviorLinks(analysis.behavior, left, right),
	a11y: a11yLinks(analysis.a11y, left, right),
	framework: frameworkLinks(analysis.framework, left, right),
	name: nameLinks(analysis.name),
});

export { linksBySignal, structureLinks, stylesLinks, behaviorLinks, a11yLinks, frameworkLinks, nameLinks };
