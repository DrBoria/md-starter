import type { StreamEvent } from "./a";

/** A consumer of the pair: its own change makes the whole island stale. */
export interface StreamLead {
	readonly event: StreamEvent;
	readonly count: number;
	readonly at: number;
	readonly note: string;
}
