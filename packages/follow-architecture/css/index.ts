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
//   syntax/styled/      one tagged template's text + expression map, the document
//                       reader, and the class attribute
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

import type { SourceFile, TaggedTemplateExpression } from "ts-morph";
import { SK } from "../entities/ast/tree";
import type { Candidate } from "../entities/facts";
import * as configError from "../report/configErrors";
import { attachClasses } from "./syntax/styled/markup";
import { tokenize } from "../utils/tokenize";
import { hostOf } from "../utils/host";
import { templateSource, expressionNodesOf, leadingCommentOf, type LeadingComment } from "./syntax/styled/template";
import type { DocumentFacts } from "./syntax/styled/document";
import { resolveDeclaration, type ResolveContext } from "./value/resolve";
import { scopeFromFacts, scopeFromProject, withObjects, type ObjectLiteral } from "./value/scope";
import { isList, isObj, type FieldValue } from "../utils/field";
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
	declarations: facts.declarations.map((declaration) => ({ ...declaration, resolution: resolveDeclaration(declaration, context) })),
});

// A template fact may be RESOLVED later, when an invariant asks about
// `resolution` and names the object role to resolve against. The recompute
// capability and its per-set cache live off the plain-data fact (a WeakMap), so
// the fact stays plain data and nothing resolves until asked.
type ResolutionEntry = { resolve: (objects: readonly ObjectLiteral[]) => DocumentFacts; cache: Map<string, DocumentFacts> };
const RESOLUTIONS = new WeakMap<object, ResolutionEntry>();

const objectSignature = (objects: readonly ObjectLiteral[]): string => objects.map((object) => `${object.name}|${object.node.getSourceFile().getFilePath()}|${object.node.getStart()}`).join(",");

// Resolve one template fact against an explicit object set (cached by that set)
// and write the readings onto the fact's declarations — the fact an invariant's
// filter reads. Idempotent: asking twice reuses the cached readings.
// eslint-disable-next-line md-code-utils/utils-uniqueness -- writes resolution in place, not a report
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
// it, so it is attached only when an invariant asks (`materialiseResolution`). A
// caller that already knows its objects (a unit test) may pass them to resolve
// eagerly.
const templateFacts = (node: TaggedTemplateExpression, options?: { objects?: readonly ObjectLiteral[] }): DocumentFacts & { tag: string; line: number | null; startLine: number | null; comment: LeadingComment } => {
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
	const fact = { tag: node.getTag().getText(), line: startLine, startLine, comment: leadingCommentOf(node), ...facts };
	const resolve = (objects: readonly ObjectLiteral[]): DocumentFacts =>
		withResolutions(facts, { scope: withObjects(scopeFromProject(sourceFile), objects), expression: (index) => expressions[index] ?? null });
	RESOLUTIONS.set(fact, { resolve, cache: new Map() });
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
// facts, the rest (SQL, GraphQL, prose, …) do not. The tag's name is recorded
// as a fact, never used as the gate.
const styledTemplates = (sf: SourceFile): TaggedTemplateExpression[] =>
	sf.getDescendantsOfKind(SK.TaggedTemplateExpression).filter((node) => isStylesheet(templateSource(node).text));

// The one entry point the pipeline calls: attach `css.*` to the candidates —
// templates first, then the class lists (CSS written in an attribute rather than
// in a template). Same facet, same call: a caller attaches `css.*` once.
const attachToCandidates = (candidates: Candidate[], { sf }: { sf: SourceFile }): Candidate[] => {
	for (const template of styledTemplates(sf).map((node) => templateFacts(node))) {
		const host = hostOf(candidates, template.line);
		if (!host) continue;
		host.css = host.css && Array.isArray(host.css.templates) ? host.css : { templates: [] };
		host.css.templates?.push(template);
	}
	attachClasses(candidates, { sf });

	return candidates;
};

// The surface the rest of the tool uses — nothing else. The readers themselves are
// modules (`syntax/*`, `value/*`, `styled/markup`, `styled/template`, `host`); a
// consumer that needs one imports its module directly, so there is no second
// "public" API to keep in step with the first.
export { attachToCandidates, stylesheetFacts, templateFacts, materialiseResolution, hostOf, tokenize, syntax };
export type { TemplateFact };
