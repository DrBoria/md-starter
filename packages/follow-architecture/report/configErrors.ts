"use strict";

// Everything the tool says about a CONFIG it cannot read. One place, because a
// message about `architecture.yaml` is shown to a person who has to fix that
// file: it must name the key, the allowed keys and why — never a stack trace
// with the reason buried in it.
//
// Each builder returns an `Error`: the caller decides whether that is fatal
// (a config is loaded once, at the start) but never what it SAYS.
//
// A message that lists the vocabulary lists its MEANINGS too (`entities/schema`
// holds both), so a reader can write the right key without a manual — and it
// never guesses what an old key meant.

import {
	SECTIONS,
	ENTITY_KEYS,
	ACTION_KEYS,
	NODE_KEYS,
	CHILD_KEYS,
	RULE_KEYS,
	WHERE_KEYS,
	type KeyDoc,
} from "@md-code/follow-architecture/entities/schema";
import type { FieldValue } from "@md-code/follow-architecture/utils/field";

// A config failure is a sentence for the reader, not a crash. `main` prints it
// and stops; anything else that throws is a bug in the engine and keeps its stack.
type ConfigError = Error & { isConfigError: boolean };
const fail = (message: string): ConfigError => Object.assign(new Error(message), { isConfigError: true });

const list = (xs: Iterable<string>): string => [...xs].map((x) => `\`${x}\``).join(", ");
const fenced = (xs: Iterable<string>): string => [...xs].join(" | ");

// Every key of a section on ONE line, then each key's meaning on its own.
const meanings = (docs: readonly KeyDoc[]): string => docs.map((d) => `\n  - \`${d.key}\` — ${d.meaning}`).join("");
const dictionary = (docs: readonly KeyDoc[]): string => `${list(docs.map((d) => d.key))}${meanings(docs)}`;

// ── the architecture file itself ──────────────────────────────────────────
const unreadable = ({ code }: { code?: string }): ConfigError =>
	fail(`architecture: cannot read the file${code ? ` (${code})` : ""}`);
const unparseable = ({ reason }: { reason: string }): ConfigError => fail(`architecture: not YAML or JSON — ${reason}`);
const notAnObject = (): ConfigError =>
	fail(`architecture: expected an object — the file must be a map of ${dictionary(SECTIONS)}`);
const unknownTopKey = ({ key }: { key: string }): ConfigError =>
	fail(`architecture: \`${key}\` is not a section. Available sections are ${dictionary(SECTIONS)}`);
const legacyRoleKey = (): ConfigError =>
	fail(
		`architecture: \`role\` is not a key in this format. Available \`where\` entries are ${dictionary(WHERE_KEYS)}\nAvailable node keys are ${dictionary(NODE_KEYS)}`,
	);
const legacyFilterKey = (): ConfigError =>
	fail(
		"architecture: `codeRole` is not a key in this format. Available references: `$entity` — the project-wide pieces of an entity, keyed by its slug",
	);
const legacyReference = ({ ref }: { ref: string }): ConfigError =>
	fail(
		`architecture: \`${ref}\` is not a reference in this format. Available references: \`$entity\` — the project-wide pieces of an entity, keyed by its slug`,
	);
// The barrel budget is the TOOL's (the rule option `barrelDepth`, the CLI's
// `--barrel-depth`), so the sentence names the option, not a config section.
const limitNotPositiveInteger = ({ key, value }: { key: string; value: FieldValue }): ConfigError =>
	fail(
		`${key}: must be a positive integer (a budget of 0 is no budget at all) — got ${JSON.stringify(value)}`,
	);
const withoutNodes = (): ConfigError =>
	fail("architecture.nodes: must be a non-empty array or object — a tree with no nodes describes no place");
const duplicateRuleIds = (ids: readonly string[]): ConfigError =>
	fail(
		`architecture.rules: ids must be unique — repeated: ${list([...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))])}`,
	);
const nodeEntityUnknown = (entity: string): ConfigError =>
	fail(`nodes: \`entity: ${entity}\` names no entity — the node gives a home to code the config never describes`);

// ── entities ─────────────────────────────────────────────────────────────
const entityNotAnObject = (): ConfigError => fail("entities: each entry must be an object with a `slug`");
const entityWithoutSlug = (): ConfigError => fail("entities: each entry needs a `slug`");
const entityInfersUnknown = ({ entity, entry }: { entity: FieldValue; entry: string }): ConfigError =>
	fail(`entities: \`${entity}\` infers by unknown entity \`${entry}\``);
const entityInfersItself = ({ entity }: { entity: FieldValue }): ConfigError =>
	fail(`entities: \`${entity}\` infers by itself`);
const unknownEntityKey = ({ entity, key }: { entity: FieldValue; key: string }): ConfigError =>
	fail(
		`entities: \`${entity}.${key}\` is not an entity key — an entity is ${dictionary(ENTITY_KEYS)}; actions belong under \`actions\``,
	);
const entityWhereNotAllowed = ({ entity }: { entity: FieldValue }): ConfigError =>
	fail(
		`entities: \`${entity}.where\` — an entity says WHAT code is, a node says WHERE it lives: move it to a child of the node that holds it — \`- { name: <file>, entity: ${entity} }\` for one file, \`- { name: <folder>, entity: ${entity} }\` for a whole folder`,
	);

const actionNotAnObject = ({ entity, action }: { entity: FieldValue; action: string }): ConfigError =>
	fail(`entities: \`${entity}.actions.${action}\` must be an object with \`where\``);
const actionWithoutWhere = ({ entity, action }: { entity: FieldValue; action: string }): ConfigError =>
	fail(`entities: \`${entity}.actions.${action}\` has no \`where\` — a permission that names nobody allows nobody`);
const unknownActionKey = ({ name, key }: { name: string; key: string }): ConfigError =>
	fail(`entities: \`${name}.${key}\` is not an action key. An action is ${dictionary(ACTION_KEYS)}`);
const unknownActionFact = ({ value, known }: { value: FieldValue; known: readonly string[] }): ConfigError =>
	fail(`entities: action says \`of: ${value}\` — the fact layer produces ${fenced(known)}`);
const scopeNotOneOf = ({ got, allowed }: { got: FieldValue; allowed: readonly string[] }): ConfigError =>
	fail(`entities: scopeAccess \`scope\` must be one of ${fenced(allowed)}, got ${JSON.stringify(got)}`);
const emptyAccessorSegments = ({ scope }: { scope: string }): ConfigError =>
	fail(`entities: scopeAccess entry for scope \`${scope}\` needs a non-empty \`segments\` list`);
// A door named by a TYPE states where the type is declared: `module.Type`. A bare
// name says nothing about which `DefaultTheme` is meant.
const accessorTypeUnqualified = ({ got }: { got: string }): ConfigError =>
	fail(`entities: scopeAccess \`type\` must be \`module.Type\` (e.g. \`styled-components.DefaultTheme\`), got ${JSON.stringify(got)}`);

// ── nodes and their children ──────────────────────────────────────────────
const unknownNodeKey = ({ node, key }: { node: string; key: string }): ConfigError =>
	fail(`nodes: \`${node}.${key}\` is not a node key — a node is structure only: ${dictionary(NODE_KEYS)}`);
const unknownChildKey = ({ node, key }: { node: string; key: string }): ConfigError =>
	fail(`nodes: \`${node}\` child key \`${key}\` is not part of the format. A child is ${dictionary(CHILD_KEYS)}`);
const unknownNodeParent = ({ node, parent }: { node: string; parent: string }): ConfigError =>
	fail(`nodes: \`${node}\` names unknown parent \`${parent}\``);
const unknownNodeChild = ({ node, child }: { node: string; child: string }): ConfigError =>
	fail(`nodes: \`${node}\` names unknown child \`${child}\``);

// ── the `aliases` map ─────────────────────────────────────────────────────
// A path that starts with `@` claims to be an alias. An unknown one is a
// declaration the config believes it made, so it fails loudly instead of
// matching nothing.
const unknownAlias = ({ specifier, known }: { specifier: string; known: readonly string[] }): ConfigError =>
	fail(`aliases: \`${specifier}\` names no alias — declared aliases are ${list(known)}`);
// A child named by an alias must be a child of ITS node: the alias names a place
// in the repo, and a place outside the node's folder is not one of its children.
const aliasOutsideNode = ({ node, child, place }: { node: string; child: string; place: string }): ConfigError =>
	fail(`nodes: \`${node}\` declares child \`${child}\`, which is \`${place}\` — outside the node's own folder`);

// ── the `where` grammar ───────────────────────────────────────────────────
const unknownWhereKey = ({ key }: { key: string }): ConfigError =>
	fail(
		`architecture: \`where\` entry key \`${key}\` is not part of the format. A \`where\` entry is one of ${dictionary(WHERE_KEYS)}`,
	);

// ── rules ────────────────────────────────────────────────────────────
const ruleNotAnObject = (): ConfigError => fail("rules: each entry must be an object with an `id`");
const ruleWithoutId = (): ConfigError => fail("rules: each entry needs an `id`");
const unknownRuleKey = ({ id, key }: { id: FieldValue; key: string }): ConfigError =>
	fail(`rules: \`${id}.${key}\` is not a key — a rule is ${dictionary(RULE_KEYS)}`);
const dedupeByNotAPlace = ({ value }: { value: string }): ConfigError =>
	fail(
		`rules: \`dedupeBy: ${value}\` is not a place — use a \`where\` entry (\`{ node: <slug> }\`, a glob, or a filter)`,
	);

// ── the engine's own tables (a broken build, not a user mistake) ───────────
const relationWithoutProducer = ({ relation }: { relation: string }): ConfigError =>
	fail(`kinds: relation \`${relation}\` is declared but has no producer`);
const undeclaredRelation = ({ relation }: { relation: string }): ConfigError =>
	fail(`kinds: \`${relation}\` has a producer but is not declared`);
const styleLanguageIncomplete = (): ConfigError => fail("css/syntax: a style language needs an `id` and `facts(text)`");
const unknownOperator = ({ op }: { op: string }): ConfigError => fail(`queries: unknown operator \`${op}\``);
const unknownListOperator = ({ op }: { op: string }): ConfigError => fail(`queries: unknown list operator \`${op}\``);
const atWithoutIndex = (): ConfigError => fail("queries: `at` needs a numeric `index`");
const invalidPattern = ({ where, pattern, reason }: { where: string; pattern: string; reason: string }): ConfigError =>
	fail(`${where}: invalid pattern \`${pattern}\` — ${reason}`);

export {
	unreadable,
	unparseable,
	notAnObject,
	unknownTopKey,
	legacyRoleKey,
	legacyFilterKey,
	legacyReference,
	withoutNodes,
	duplicateRuleIds,
	nodeEntityUnknown,
	entityNotAnObject,
	entityWithoutSlug,
	entityInfersUnknown,
	entityInfersItself,
	unknownEntityKey,
	entityWhereNotAllowed,
	actionNotAnObject,
	actionWithoutWhere,
	unknownActionKey,
	unknownActionFact,
	scopeNotOneOf,
	emptyAccessorSegments,
	accessorTypeUnqualified,
	unknownNodeKey,
	unknownChildKey,
	unknownNodeParent,
	unknownNodeChild,
	unknownAlias,
	aliasOutsideNode,
	unknownWhereKey,
	ruleNotAnObject,
	ruleWithoutId,
	unknownRuleKey,
	dedupeByNotAPlace,
	relationWithoutProducer,
	undeclaredRelation,
	styleLanguageIncomplete,
	limitNotPositiveInteger,
	unknownOperator,
	unknownListOperator,
	atWithoutIndex,
	invalidPattern,
};
export type { ConfigError };
