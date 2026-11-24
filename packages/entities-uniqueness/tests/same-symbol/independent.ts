// Two independently declared shapes that happen to be identical. Nothing is
// imported, so these are a real duplicate pair.
export interface IndependentSnapshotA {
	id: string;
	label: string;
	count: number;
}

export interface IndependentSnapshotB {
	id: string;
	label: string;
	count: number;
}
