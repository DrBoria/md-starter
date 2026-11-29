"use strict";

// CSS as a FACT SOURCE, next to `ast` (which is the language). The engine has no
// opinion about styles: it says what is written — which declarations, which
// values were typed by hand, which `var(--x)` and which object paths were read —
// and the rules decide what that means.
//
// The facet is FUNCTIONS over a SYNTAX, never a closed implementation:
//
//   syntax/language.ts  the StyleLanguage contract + the registry
//   syntax/css/         `.css`: postcss parser, variables, `var()` references,
//                       and the content gate
//   syntax/<other>/     another stylesheet language with its own variable
//                       notation (`$x`), registered beside the first
//   syntax/styled/      one tagged template's text + expression map, the style
//                       tags, the document reader, and the class attribute
//   syntax/tailwind/    class names, read through Tailwind itself
//   value/              what a value resolves to (pieces, fold, path, scope)
//   index.ts            this file: the entry points the pipeline calls
//
// Adding a language is a `syntax.register()`, not a change here; a rule written
// against `css.declarations` keeps working because the SHAPE is the contract.
//
// CSS-in-JS is the same pipeline over a substituted template: `${expr}` becomes
// blanks of its own length, the position map keeps the link back to TypeScript,
// so a declaration value can be reported as "read from an object" or "typed by
// hand".

import * as path from "node:path";
import { type Node, type Project, type SourceFile, type TaggedTemplateExpression } from "ts-morph";
import { SK } from "@md-code/follow-architecture/entities/ast/tree";
import type { Candidate, CssFacts, CssTemplateFact } from "@md-code/follow-architecture/entities/facts";
import * as configError from "@md-code/follow-architecture/report/configErrors";
import { attachClasses } from "./syntax/styled/markup";
import { isStyleTag } from "./syntax/styled/tags";
import { attach } from "@md-code/follow-architecture/frameworks/facet";
import { tokenize } from "@md-code/follow-architecture/utils/tokenize";
import { hostOf } from "@md-code/follow-architecture/utils/host";
import { templateSource, templateLiteralSource, expressionNodesOf, leadingCommentOf, type LeadingComment } from "./syntax/styled/template";
import type { DocumentFacts } from "./syntax/styled/document";
import { resolveDeclaration, type ResolveContext } from "./value/resolve";
import { scopeFromFacts, scopeFromProject, withObjects, type ObjectLiteral } from "./value/scope";
import { isList, isObj, type FieldValue } from "@md-code/follow-architecture/utils/field";
import { isStylesheet } from "./syntax/css/gate";
import * as syntax from "./syntax/language";
import type { StyleLanguage } from "./syntax/language";

// The language that reads a substituted template: whatever is registered under
// `css`, so a consumer that replaces the language replaces the reading too.
const cssLanguage = (): StyleLanguage => {
	const language = syntax.byId("css");
	if (!language) throw configError.styleLanguageIncomplete();

	return language;
};

// Every declaration of a document gets its RESOLUTION: the concrete value(s) it
// reaches with `var()`, `$var` and `${expression}` walked to the bottom, the
// object literal and media variant each reading belongs to, the grammar's verdict,
// and what could not be read. Nothing is dropped silently.
const withResolutions = (facts: DocumentFacts, context: ResolveContext): DocumentFacts => ({
	...facts,
	declarations: facts.declarations.map((declaration) => ({
		...declaration,
		resolution: resolveDeclaration(declaration, context),
	})),
});

// A template fact may be RESOLVED later, when a rule asks about
// `resolution` and names the object entity to resolve against. The recompute
// capability and its per-set cache live off the plain-data fact (a WeakMap), so
// the fact stays plain data and nothing resolves until asked.
type ResolutionEntry = {
	resolve: (objects: readonly ObjectLiteral[]) => DocumentFacts;
	cache: Map<string, DocumentFacts>;
};
const RESOLUTIONS = new WeakMap<object, ResolutionEntry>();

const objectSignature = (objects: readonly ObjectLiteral[]): string =>
	objects
		.map((object) => `${object.name}|${object.node.getSourceFile().getFilePath()}|${object.node.getStart()}`)
		.join(",");

// Resolve one template fact against an explicit object set (cached by that set)
// and write the readings onto the fact's declarations — the fact a rule's
// filter reads. Idempotent: asking twice reuses the cached readings.

const materialiseResolution = (template: { declarations?: FieldValue }, objects: readonly ObjectLiteral[]): void => {
	const entry = RESOLUTIONS.get(template);
	if (!entry) return;
	const key = objectSignature(objects);
	let resolved = entry.cache.get(key);
	if (!resolved) {
		resolved = entry.resolve(objects);
		entry.cache.set(key, resolved);
	}
	const declarations = template.declarations;
	if (!isList(declarations)) return;
	// Facts are plain, freshly built data; the declarations carry an open index
	// the filter engine reads, so the resolution is written onto them in place.
	declarations.forEach((declaration, index) => {
		if (isObj(declaration)) Object.assign(declaration, { resolution: resolved?.declarations[index]?.resolution });
	});
};

// Facts for one styled/CSS template held by a candidate. The substituted template
// is plain CSS, so it is read by the `css` language whatever file it sits in.
// RESOLUTION is NOT computed here: classification and the raw readings never need
// it, so it is attached only when a rule asks (`materialiseResolution`). A
// caller that already knows its objects (a unit test) may pass them to resolve
// eagerly.
// The resolution capability, registered for a template FACT: recompute the
// declarations against an explicit object set, caching each set. Kept beside the
// fact (a WeakMap), so the fact itself stays plain data.
const registerResolution = (
	fact: DocumentFacts,
	sourceFile: SourceFile,
	expressions: ReturnType<typeof expressionNodesOf>,
): void => {
	const resolve = (objects: readonly ObjectLiteral[]): DocumentFacts =>
		withResolutions(fact, {
			scope: withObjects(scopeFromProject(sourceFile), objects),
			expression: (index) => expressions[index] ?? null,
		});
	RESOLUTIONS.set(fact, { resolve, cache: new Map() });
};

// A template fact that came back from a RECORD carries no capability (a record
// is data). The node is the one thing a record cannot hold, so it is found by
// the position the fact kept: the same template, the same expressions.
// The fact arrives as an opaque object (a record is JSON, not a class): the two
// things this needs — its position and proof that it is a document fact — are
// read with checks, so nothing is asserted into existence.
const startOf = (fact: object): number | undefined => {
	const start = "start" in fact ? fact.start : undefined;

	return typeof start === "number" ? start : undefined;
};

const isDocumentFacts = (fact: object): fact is DocumentFacts =>
	"syntax" in fact && "parsed" in fact && "declarations" in fact;

const restoreResolution = (fact: object, rel: string, project: Project): void => {
	const start = startOf(fact);
	if (start === undefined || RESOLUTIONS.has(fact) || !isDocumentFacts(fact)) return;
	const sourceFile = project.getSourceFile(path.resolve(project.getCompilerOptions().baseUrl ?? ".", rel));
	// `start` is the template's first character, which sits on its tag — walking
	// up from there lands on the template itself, the node `templateFacts` read.
	const found = sourceFile?.getDescendantAtPos(start)?.getFirstAncestorByKind(SK.TaggedTemplateExpression);
	if (!sourceFile || !found || found.getStart() !== start) return;
	registerResolution(fact, sourceFile, expressionNodesOf(found.getTemplate()));
};

const templateFacts = (
	node: TaggedTemplateExpression,
	options?: { objects?: readonly ObjectLiteral[]; record?: boolean },
): DocumentFacts & { tag: string; line: number | null; startLine: number | null; comment: LeadingComment } => {
	const { text, exprs } = templateSource(node);
	const facts = cssLanguage().facts(text, { exprs });
	// The expressions the template quoted, by index — the way a blank in the
	// substituted text gets back to its TypeScript question.
	const expressions = expressionNodesOf(node.getTemplate());
	const sourceFile = node.getSourceFile();
	// Declaration lines are numbered INSIDE the template text (postcss counts
	// from 1 at the first character after the backtick). `startLine` is the
	// template's own line in the FILE, so a consumer can place any declaration
	// on the file's line grid: startLine + decl.line - 1.
	const startLine = node.getStartLineNumber();
	const fact = {
		tag: node.getTag().getText(),
		line: startLine,
		startLine,
		// The template's own position: the ONE thing a record needs to get the
		// node back, and the reason `restoreResolution` can exist at all.
		start: node.getStart(),
		comment: leadingCommentOf(node),
		...facts,
	};
	// A fact read FOR A RECORD is plain data and outlives the project that read it:
	// the capability holds the `SourceFile`, so registering it would keep a whole
	// project alive through one string of JSON. The check restores it by position,
	// and only when a rule actually asks (`restoreResolution`).
	if (!options?.record) registerResolution(fact, sourceFile, expressions);
	if (options?.objects) materialiseResolution(fact, options.objects);

	return fact;
};

// One template's facts — derived from its ONE producer.
type TemplateFact = ReturnType<typeof templateFacts>;

// Facts for a whole stylesheet file — the same shape, so one rule reads both. The
// language is chosen by extension; a syntax nobody registered produces nothing
// instead of being read as CSS. A stylesheet has no TypeScript expressions and
// reads no object literals, so it resolves eagerly against its own variables.
const stylesheetFacts = (rel: string, text: string): DocumentFacts | null => {
	const language = syntax.forFile(rel);
	if (!language) return null;
	const facts = language.facts(text);

	return withResolutions(facts, { scope: scopeFromFacts(facts), expression: () => null });
};

// Every CSS template in the file, as its own fact set. ANY tagged template is
// offered to the grammar: the ones whose substituted text reads as CSS become
// facts, the rest (SQL, GraphQL, prose, …) do not. The tag's name is recorded as a
// fact and never decides for a body that has text — with ONE exception: a template
// whose tag is a styled-components style word AND whose substituted text is
// nothing but blanks is a stylesheet all the same, because a body made only of
// `${…}` IS the style block (`css`${…}``), its declarations living inside the
// interpolation. See `syntax/styled/tags`.
const styledTemplates = (sf: SourceFile): TaggedTemplateExpression[] =>
	sf.getDescendantsOfKind(SK.TaggedTemplateExpression).filter((node) => {
		const { text } = templateSource(node);

		return isStylesheet(text) || (text.trim() === "" && isStyleTag(node.getTag().getText()));
	});

// The one entry point the pipeline calls: attach `framework.css.*` to the
// candidates — templates first, then the class lists (`framework.tailwind.*`, CSS
// written in an attribute rather than in a template). Same facet, same call: a
// caller attaches the style facts once. The namespace is written through
// `frameworks/facet#attach`, so a component or test reading already on the
// candidate is kept and the style facts sit beside it.
// CSS written as a STRING: a plain literal or an UNTAGGED template whose text the
// grammar reads as CSS. Same gate as a template — the text decides, not the
// syntax it was written in — so a rule about hand-written style has one fact to
// read wherever the style was spelled. The fact names the line and the first
// selector, so a sentence can point at the rule it builds.
type CssStringFact = {
	line: number;
	start: number;
	selector: string | null;
	declarations: DocumentFacts["declarations"];
};

type StringSource = { text: string; line: number; start: number };

// Every string a file spells that parses as CSS, with its place: the untagged
// templates (a `≠` tag's template was read as a template already), and the plain
// string literals — the `matchedCss` shape.
const stringSources = (sf: SourceFile): StringSource[] => {
	const untagged = (node: Node): boolean => node.getParent()?.getKind() !== SK.TaggedTemplateExpression;
	const out: StringSource[] = [];
	const keep = (text: string, node: Node): void => {
		if (untagged(node)) out.push({ text, line: node.getStartLineNumber(), start: node.getStart() });
	};
	for (const node of sf.getDescendantsOfKind(SK.NoSubstitutionTemplateLiteral)) keep(node.getLiteralText(), node);
	for (const node of sf.getDescendantsOfKind(SK.StringLiteral)) keep(node.getLiteralValue(), node);
	for (const node of sf.getDescendantsOfKind(SK.TemplateExpression)) keep(templateLiteralSource(node).text, node);

	return out;
};

const cssStringFacts = (sf: SourceFile): CssStringFact[] =>
	stringSources(sf)
		.filter((source) => isStylesheet(source.text))
		.map((source) => {
			const facts = cssLanguage().facts(source.text, { exprs: [] });

			return {
				line: source.line,
				start: source.start,
				selector: facts.rules[0]?.selector ?? null,
				declarations: facts.declarations,
			};
		});

const attachEach = <T>(
	candidates: Candidate[],
	entries: readonly T[],
	lineOf: (entry: T) => number,
	into: (css: CssFacts, entry: T) => CssFacts,
): void => {
	for (const entry of entries) {
		const host = hostOf(candidates, lineOf(entry));
		if (!host) continue;
		attach(host, { css: into(host.framework?.css ?? {}, entry) });
	}
};

const withTemplate = (css: CssFacts, template: CssTemplateFact): CssFacts => ({
	...css,
	templates: [...(Array.isArray(css.templates) ? css.templates : []), template],
});

const withString = (css: CssFacts, string: CssStringFact): CssFacts => ({
	...css,
	strings: [...(Array.isArray(css.strings) ? css.strings : []), string],
});

const attachToCandidates = (
	candidates: Candidate[],
	{ sf, record = false }: { sf: SourceFile; record?: boolean },
): Candidate[] => {
	attachEach(candidates, styledTemplates(sf).map((node) => templateFacts(node, { record })), (t) => t.line, withTemplate);
	attachClasses(candidates, { sf });
	attachEach(candidates, cssStringFacts(sf), (string) => string.line, withString);

	return candidates;
};

// A checked file's templates need their capability no longer: the check has
// already written every reading onto the fact. The capability is a closure over
// the live source (a record cannot hold a node), so keeping it after the check is
// what pins the file's whole project in memory for the rest of the run.
const forgetResolutions = (candidates: readonly Candidate[]): void => {
	for (const candidate of candidates)
		for (const template of candidate.framework?.css?.templates ?? []) RESOLUTIONS.delete(template);
};

// The surface the rest of the tool uses — nothing else. The readers themselves are
// modules (`syntax/*`, `value/*`, `styled/markup`, `styled/template`, `host`); a
// consumer that needs one imports its module directly, so there is no second
// "public" API to keep in step with the first.
export {
	attachToCandidates,
	stylesheetFacts,
	templateFacts,
	materialiseResolution,
	restoreResolution,
	forgetResolutions,
	hostOf,
	tokenize,
	syntax,
};
export type { TemplateFact };
