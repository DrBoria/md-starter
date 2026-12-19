"use strict";

// runner/index.ts — the single entry of the `runner` layer (§1.2 and §2.3:
// index-runner, worker-pool, normalize-worker, match-worker — the sole owner of
// ts-morph and of the two-phase pool). Exports: the batch run, the pool, the job/answer types.

export type { BatchResult, EdgeDraft } from "./index-runner";
export { runSinglePassBatch } from "./index-runner";
export type { RelationTarget, RelationTargetShape } from "./relation-targets";
export { resolveRelationTarget } from "./relation-targets";

export type { MatchAnswer, MatchJob, NormalizeAnswer, NormalizeJob, WorkerPoolOptions } from "./worker-pool";
export { runMatchPhase, runNormalizePhase, runTwoPhasePool } from "./worker-pool";
