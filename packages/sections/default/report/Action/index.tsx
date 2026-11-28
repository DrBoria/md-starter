import React from "react";

import { Block, Ink } from "./styles.js";

/** The action a finding recommends, drawn under its diff. */
export interface ActionNoteProps {
	/** The sentence the run suggests: what to change, and what to call instead.
	 * A payload may carry the action without the sentence, so it stays optional. */
	text?: string;
}

/**
 * The fix a finding recommends, under the evidence it was concluded from: the
 * `Fix.` lead-in in the zone's positive ink and then the sentence itself. One
 * strong, one line — the decision it belongs to is the panel around it, so the
 * block adds no title and no link of its own.
 */
export const ActionNote = ({ text }: ActionNoteProps) => (
	<Block>
		<Ink>Fix.</Ink> {text}
	</Block>
);
