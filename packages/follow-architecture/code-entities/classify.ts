// Classify the file's candidates against the entities.
//
// `classifyEntities(candidates, entities)` returns:
//   • `present` — the flat list of entity names present in the file
//   • `entityCtx` — `{ present, candidates }` where `candidates` are the
//     enriched facts (each carrying `entity`, `parentEntity`, and
//     `calls[].targetEntity`).
//
// The input candidates array is NOT mutated in place — a shallow copy
// (plus a copy of `calls`) is enriched, so the original facts the
// pipeline built stay untouched.
//
// File-level `when` filters consume `ctx.facts` (which already includes
// `entities` and `candidates`), so no separate predicate language is needed.
import { enrichWithEntities } from "./connector";
import { definitionsOf, firstMatch } from "@md-code/follow-architecture/utils/classify";
import { readWhen } from "@md-code/follow-architecture/utils/read-when";
import type { Arch, Entities } from "@md-code/follow-architecture/entities/architecture";
import type { Candidate, FileFacts } from "@md-code/follow-architecture/entities/facts";

// A file has a nature an entity may describe: the file's own facts are asked
// against the same `infer` filters. The first entity whose infer matches the
// FILE facts describes the module scope — the same first-match-wins order the
// pieces use (the shared `utils/classify` walk). An entity inferred from a piece's
// shape (`kind.own`) simply does not match the file. The qualified read is the
// shared `readWhen`: only a file that is there is asked.
const fileEntityOf = (
	fileFacts: FileFacts | null | undefined,
	entities: Entities | null | undefined,
	arch?: Arch | null,
): string | null =>
	readWhen(
		fileFacts,
		(f) => f != null,
		(f) => firstMatch(f, definitionsOf(entities), { ...f, arch }),
		null,
	);

const classifyEntities = (
	candidates: Candidate[] | null | undefined,
	entities: Entities | null | undefined,
	arch?: Arch | null,
	fileFacts: FileFacts | null = null,
): { present: string[]; candidates: Candidate[]; entityCtx: { present: string[]; candidates: Candidate[] } } => {
	const copy = (candidates ?? []).map((c) => ({ ...c, calls: (c.calls ?? []).map((x) => ({ ...x })) }));
	// A PIECE is asked about itself: the file's `imports`/`exports` are the MODULE's
	// facts, and a `const` that merely lives beside a mount is not the mount
	// (`pieceOnly`). Whatever the piece cannot answer from its own facts is the
	// module's question — answered once, below.
	enrichWithEntities(copy, entities, arch, { pieceOnly: true });

	const present = copy.map((c) => c.entity).filter((r): r is string => Boolean(r));
	// The MODULE answers for the file: the entity the FILE's facts match (a barrel,
	// a theme mount) is present here even when pieces of the same file carry
	// entities of their own — one entry per entity. The module scope also answers
	// for statements no piece owns (`export * from`, an entry's `createRoot(…)`).
	const fileEntity = fileEntityOf(fileFacts, entities, arch);
	if (fileEntity && !present.includes(fileEntity)) present.push(fileEntity);

	return { present, candidates: copy, entityCtx: { present, candidates: copy } };
};

export { classifyEntities };
