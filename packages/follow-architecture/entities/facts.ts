"use strict";

// THE SHAPE OF THE FACTS. Every producer in `entities/ast` writes one of these
// shapes; every consumer (queries, location, nodes, rules, report) reads
// them through it. They are plain data — object type aliases, so a fact is
// assignable to the `FieldValue` model the filter engine walks, and no consumer
// ever meets an untyped value.
//
// Nullability is not repeated on optionals: the renderer reads a missing field
// and an absent one the same way, so the shapes stay data-first.

import type { FieldValue } from "@md-code/follow-architecture/utils/field";
import type { ClassFact } from "@md-code/follow-architecture/css/syntax/tailwind/tailwind";

// What every facet of "what is this node" answers: `{ is, name, line }`.
// The `name`/`line` pair is shared by every located facet.
type Located = { name?: string | null; line?: number };
type Descriptor = Located & { is: string };

// A member of an object literal or an inline type: its name, its kind, its
// declared type, and — when the initializer is a literal — the VALUE written.
type MemberFact = {
	name: string | null;
	is: string;
	type?: string | null;
	value?: string | number | null;
	members?: MemberFact[];
};

// One member of anything with members — object literal, inline shape, enum, or
// class body. It is `MemberFact` with every field made optional and the extra
// positions a class member may carry.
type AnyMember = Omit<Partial<MemberFact>, "members"> & {
	members?: AnyMember[];
	line?: number;
	private?: boolean;
	static?: boolean;
	readonly?: boolean;
	accessor?: boolean;
	visibility?: string | null;
	decorators?: DecoratorFact[];
};

// One node below its root, relative to it: the descriptor plus depth, text and
// the facets that particular node carries (`type` for a cast, `members` for an
// object literal, `nested` for a function/loop inside another).
type DescendantFact = Descriptor & {
	depth: number;
	type?: string | null;
	members?: MemberFact[];
	nested?: boolean;
};

// An object literal a file offers, as the record keeps it: the entity slug its
// declaration classifies as, the declaration's name and the literal's position.
// The node itself is never kept — `objectsFor` materialises it from the position
// when a rule resolves CSS against it.
type RecordObject = { entity: string; name: string; start: number };

// What a declaration is initialised with.
type Initializer = Pick<MemberFact, "is" | "members"> & {
	origin: string | null;
	value?: string | number;
};

// `x as Foo` / `x satisfies Foo` / `<Foo>x`.
type Assertion = { form: string; type: string | null; isConst: boolean };

// A decorator, by the NAME a filter matches (`Component`) and its full text.
type DecoratorFact = Located & { full: string; line: number; name: string | null };

// What a declaration is, spelled and situated: the node's own position in the
// tree plus the words on it (`modifiers`, `decorators`, `assertion`, `disposable`).
// Every facet is optional: a candidate that lacks one simply omits it (a
// comment's trivia kind answers `own` alone; `chain` is attached by the depth
// walk after collection) — the same data-first rule every other fact follows.
type KindFact = {
	own?: Descriptor;
	parent?: Descriptor | null;
	ancestors?: Descriptor[];
	children?: Descriptor[];
	siblings?: Descriptor[];
	descendants?: DescendantFact[];
	initializer?: Initializer | null;
	modifiers?: string[];
	decorators?: DecoratorFact[];
	assertion?: Assertion | null;
	disposable?: boolean;
	chain?: { name: string }[];
};

// One argument a call hands over, with the file declaring its type.
type ArgumentFact = { index: number; text: string; kind: string; root: string | null; type: string };

// A call the code makes.
type CallFact = {
	kind: string;
	origin: string | null;
	action: string | null;
	module: string | null;
	target: { path: string; name: string | null } | null;
	receiverOnly: boolean;
	bare: boolean;
	arguments: ArgumentFact[];
	// Attached by the connector: the entity of the function the call targets.
	targetEntity?: string | null;
};

// A value a function yields.
type ReturnFact = { kind: string; exprKind: string | null; origin: string | null; members: MemberFact[] };

// A field of a destructured parameter.
type BindingFact = { name: string | null; type: string | null; typeFile: string | null };

// One parameter of a function: a binding plus the call-side flags.
type ParameterFact = BindingFact & { name: string; optional: boolean; rest: boolean; bindings: BindingFact[] };

// One control-flow node a piece runs itself.
type BranchFact = Located & { is: string; line: number };

// One write — assignment, method call, delete, freeze — with where it lands.
type AssignmentFact = {
	line: number;
	target: string;
	method?: string | null;
	value?: string | null;
	via: string;
	performed?: boolean;
	type?: string | null;
	module?: string | null;
	param?: boolean;
	onThis?: boolean;
	local?: boolean;
	// The write is a call on a state SETTER (`const [count, setCount] = useState(…)`):
	// the value it changes is a container of this file, and the edge it forms is
	// judged against the entity that container IS.
	state?: boolean;
	relation?: string | null;
};

// Who uses a published name.
type ReferencesFact = { total: number; outside: number; files: string[]; usedIn: string[] };

// Where a candidate sits.
type LocationFact = { path: string | null; piece: string | null; nested?: boolean };

// One constructor parameter of a class.
type ConstructorParam = { name: string; type: string | null; decorators: DecoratorFact[] };

// ── facet namespaces ─────────────────────────────────────────────────────────
// A facet attaches its facts to the candidates it understands; the core stays
// framework- and syntax-free. These are the STRUCTURAL shapes of those facts —
// plain data, so a candidate stays assignable to the `FieldValue` model the
// filter engine walks. The rich fact shapes live with their producers
// (`css/syntax/styled/document`, `css/syntax/tailwind`, `frameworks/*`); a
// namespace carries them as lists of records, and a rule reads the fields it names.
//
// There is ONE namespace for every reader that is not the TypeScript AST —
// `framework` — and each reader owns a branch of it: a framework module
// (`frameworks/*`) writes the component and test readings, the style facet
// (`css/*`) writes `framework.css` and `framework.tailwind`. A rule therefore
// says `framework.css.templates` whatever read it, and a candidate never grows a
// second facade beside this one.

// One CSS template's facts, as the candidate carries them: the document fact set
// plus the tag, the line, and the doc above it.
type CssTemplateFact = {
	tag?: string;
	line?: number | null;
	startLine?: number | null;
	comment?: { text: string; line: number | null } | null;
	declarations?: { readonly [key: string]: FieldValue }[];
	rules?: { readonly [key: string]: FieldValue }[];
	literals?: { readonly [key: string]: FieldValue }[];
	vars?: string[];
	exprs?: { readonly [key: string]: FieldValue }[];
	readonly [key: string]: FieldValue;
};

// One class token's facts, as the candidate carries them: the class-syntax
// reader's OWN reading (whatever it reports — a Tailwind utility today, any
// registered syntax tomorrow) plus the attribute line it was written on.
// DERIVED from the one producer, so the fact shape can never drift from what
// the facet actually attaches. The open record keeps it plain data for the
// filter engine.
type CssClassFact = ClassFact & { line?: number | null; readonly [key: string]: FieldValue };

// `framework.css`: the templates read from the file's tagged templates. Optional —
// a file with no style block carries none.
// CSS written as a STRING instead of a styled block: a plain literal or an
// untagged template whose text the grammar reads as CSS. The same reading as a
// template, minus the tag — no theme, no review, no home.
type CssStringFact = {
	line?: number | null;
	start?: number;
	selector?: string | null;
	declarations?: { readonly [key: string]: FieldValue }[];
	readonly [key: string]: FieldValue;
};

type CssFacts = { templates?: CssTemplateFact[]; strings?: CssStringFact[] };

// `framework.tailwind`: the class lists read from a class attribute. Optional, and
// separate from `css` because a class list is a different reading (utilities, not
// declarations): a rule about dead styling asks about one, a rule about a second
// styling system asks about the other.
type TailwindFacts = { classes?: CssClassFact[] };

// `framework.test`: a file written for a test runner. `runner` is the module the
// test API was imported from (a TYPE-only import names no runtime, so a file that
// only borrows a test type is not a test file); the numbers are what the file
// CALLS — `it`/`test`, `expect`, the snapshot matchers, the mocks — and the hooks
// are the ones it installs, by name. Every field is optional: a reader writes only
// what it read.
type TestFacts = {
	runner?: string | null;
	cases?: number;
	asserts?: number;
	hooks?: string[];
	snapshots?: number;
	mocks?: number;
	readonly [key: string]: FieldValue;
};

// One JSX element a component renders, with the attributes and spreads it passes.
type JsxElementFact = {
	tag: string | null;
	line: number | null;
	attributes: { name: string; value: string | null }[];
	spreads: string[];
};

// One attribute that passes a theme value down: the attribute, the element it is
// written on, and the line it is written at.
type ThemePropFact = { line: number | null; attribute: string; target: string | null };

// One way a piece hands work to another: the target's name and, when it is
// imported, the module it is declared in (`null` means the same file). A
// rendered component and a called function are the SAME link shape — the depth
// walk follows either — so the type lives here once and `ast/depth` reuses it.
type Link = { name: string; module: string | null };

// The `framework` namespace: the one home for every reading that is not the AST's.
// A component reader writes what the piece renders and hands down (`id`,
// `component`, `props`, `forwarded`, and `jsx`/`links` when it read markup); the
// test reader writes `test`; the style facet writes `css` and `tailwind`. The
// fields are optional because a reader writes only what it read — a candidate that
// carries `framework.css` alone was never asked whether it is a component.
type FrameworkFacts = {
	// Which reader's reading the candidate carries (`react`, `vue`, `angular`,
	// `test`). Written by the component readers, and by the test reader only where
	// no component reader spoke.
	id?: string | null;
	component?: boolean;
	props?: string[];
	forwarded?: string[];
	jsx?: JsxElementFact[];
	// Attributes whose expression reads a value that came out of `useTheme()`: the
	// theme handed to a child as a prop, which is the one way a look travels
	// without being read where it is used.
	themeProps?: ThemePropFact[];
	links?: Link[];
	// This piece is referenced by an event attribute (`onClick={close}`) — the
	// framework's convention, not a name list. An entity infers from it like any fact.
	handler?: boolean;
	css?: CssFacts;
	tailwind?: TailwindFacts;
	test?: TestFacts;
};

// THE candidate: a piece of code an entity classifies. Every field a producer may
// give is listed; a candidate that lacks one simply omits it.
type Candidate = {
	name?: string | null;
	location?: LocationFact;
	lines?: number[];
	kind?: KindFact;
	returns?: ReturnFact[];
	calls?: CallFact[];
	branches?: BranchFact[];
	assignments?: AssignmentFact[];
	parameters?: ParameterFact[];
	exported?: boolean;
	mutable?: boolean;
	// Where the declaration starts in its file, and how wide it is: the pair finds
	// the same node again on another project, which is how a record that carries no
	// syntax still gets the checker's answer (`fillUsage`).
	at?: number;
	len?: number;
	references?: ReferencesFact | null;
	implementations?: number | null;
	members?: AnyMember[];
	staticBlocks?: number;
	extends?: string | null;
	implements?: string[];
	constructorParams?: ConstructorParam[];
	hasConstructor?: boolean;
	text?: string;
	entity?: string | null;
	// Attached by the connector (classification) and the facets, not by the AST:
	parentEntity?: string | null;
	framework?: FrameworkFacts;
	file?: FileFacts;
};

// A leaf of a path: the file's own names.
type Leaf = { path: string; segments: string[]; exts: string[]; fileName: string; words: string[] };

// A place: a leaf plus the files in its folder and its siblings.
type Place = Leaf & { files: Leaf[]; siblings: Leaf[] };

// One way a module is brought in.
type ImportFact = {
	form: string;
	source: string | null;
	typeOnly?: boolean;
	named?: string[];
	// The names AS WRITTEN, parallel to `named`: `import { a as b }` binds `b`
	// locally but asks the module for `a`, and a law that names a symbol (a theme,
	// a provider) is about the symbol, not the local spelling.
	imported?: string[];
	// Where each of `named` is DECLARED, found by walking the re-export chain
	// (`ast/export-chain`); `null` where the chain does not answer.
	declaring?: (string | null)[];
	line: number;
	piece?: string | null;
	resolved?: string | null;
	defaultName?: string;
	namespaceName?: string;
};

// One way code leaves the module — an import's shared fields plus what only an
// export names. `typeOnly` separates `export type … from` (erased at compile
// time, binds nothing at runtime) from a value re-export of the same shape.
type ExportFact = Pick<ImportFact, "form" | "source" | "line" | "piece" | "named" | "typeOnly"> & {
	from?: string | null;
	name?: string | null;
	// The names BEFORE `as`, parallel to `named`: `export { default as codeEditor }`
	// publishes `codeEditor` and asks its module for `default`.
	original?: string[];
	// Where each re-exported name is declared (see `ImportFact.declaring`).
	declaring?: (string | null)[];
};

// One member of another module this file reads.
type ReadFact = { module: string; what: string; line: number; piece: string | null };

// A whole file's facts.
type FileFacts = {
	lines: number[];
	imports: ImportFact[];
	exports: ExportFact[];
	location: Place;
	reads: ReadFact[];
	kind: { own: Descriptor; descendants: DescendantFact[] };
	candidates: Candidate[];
	entities: string[];
};

export type {
	Located,
	Descriptor,
	MemberFact,
	AnyMember,
	DescendantFact,
	RecordObject,
	Initializer,
	Assertion,
	DecoratorFact,
	KindFact,
	ArgumentFact,
	CallFact,
	ReturnFact,
	BindingFact,
	ParameterFact,
	BranchFact,
	AssignmentFact,
	ReferencesFact,
	LocationFact,
	ConstructorParam,
	CssTemplateFact,
	CssStringFact,
	CssClassFact,
	CssFacts,
	ThemePropFact,
	TailwindFacts,
	TestFacts,
	JsxElementFact,
	Link,
	FrameworkFacts,
	Candidate,
	Leaf,
	Place,
	ImportFact,
	ExportFact,
	ReadFact,
	FileFacts,
};
