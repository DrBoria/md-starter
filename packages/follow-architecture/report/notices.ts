"use strict";

// A NOTICE is NOT a finding. No rule was broken: the tool could not READ
// something — a facet threw on a file, a stylesheet parser rejected a value, a
// config file did not load. It still belongs to the report, because a reader has
// to be told that an answer is PARTIAL, and a bare `console.warn` only ever
// reached a terminal nobody looks at twice.
//
// One sentence, one place: whoever notices the problem states the subject (what
// was being read) and the reason. Nothing here decides wording per caller.
//
// A line is born while ONE file is read, and the run that answers from a record
// never reads that file again — so the lines of a reading are CAPTURED into the
// record (`beginNotices`) and REPEATED when the record is used (`replayNotices`).
// The report is then the same whether the file was read now or in an earlier run.

type Sink = { lines: string[]; seen: Set<string> };

const sink = (): Sink => ({ lines: [], seen: new Set<string>() });

const run = sink();
// The sink of the file being read, when a reading owns one; `null` means a line
// goes straight into the run's list.
let reading: Sink | null = null;

const keep = (line: string): void => {
	const target = reading ?? run;
	if (target.seen.has(line)) return;
	target.seen.add(line);
	target.lines.push(line);
};

const notice = (subject: string, reason: string): string => {
	const line = `${subject}: ${reason}`;
	keep(line);
	return line;
};

// A reading takes the lines it produces: `end()` closes the capture and hands
// back what was read, so the record can carry them.
const beginNotices = (): { lines: string[]; end: () => string[] } => {
	const previous = reading;
	const mine = sink();
	reading = mine;
	return {
		lines: mine.lines,
		end: () => {
			reading = previous;
			return mine.lines;
		},
	};
};

// A record repeats what its reading produced, once per run: dedupe keeps a line
// that the run already printed out of the list a second time.
const replayNotices = (lines: readonly string[] | null | undefined): void => {
	for (const line of lines ?? []) keep(line);
};

// The run hands its notices to the report and starts clean: the dedupe is the
// memory of ONE report, so it goes with the lines it kept out of it.
const takeNotices = (): string[] => {
	const lines = run.lines.splice(0, run.lines.length);
	run.seen.clear();

	return lines;
};

const resetNotices = (): void => {
	run.lines.length = 0;
	run.seen.clear();
	reading = null;
};

export { notice, beginNotices, replayNotices, takeNotices, resetNotices };
