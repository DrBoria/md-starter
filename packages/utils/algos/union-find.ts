// ── EQUIVALENCE CLASSES OVER 0..size-1 ──────────────────────────────────────
//
// The smallest useful disjoint-set structure: ids are dense integers, every id
// starts in its own class, `union` merges two classes, `find` answers "which
// class is this id in". Callers that need the classes themselves read `groups`.
//
// Full path compression (a second pass that points every node on the path at the
// root) + union by rank: both operations are effectively constant, and no
// recursion, so a long chain of unions cannot blow the stack.
//
// Determinism matters to every consumer that reports these classes: `groups`
// returns members ascending and orders the groups by their smallest member, so
// the same union sequence always yields the same listing.

type UnionFind = {
	find: (id: number) => number;
	union: (a: number, b: number) => boolean;
	connected: (a: number, b: number) => boolean;
	size: () => number;
	groupCount: () => number;
	groups: () => number[][];
};

const createUnionFind = (size: number): UnionFind => {
	const parent = new Int32Array(size);
	const rank = new Uint8Array(size);
	for (let id = 0; id < size; id += 1) parent[id] = id;
	let classes = size;

	const find = (id: number): number => {
		let root = id;
		while (parent[root] !== root) root = parent[root];
		let walk = id;
		while (parent[walk] !== root) {
			const next = parent[walk];
			parent[walk] = root;
			walk = next;
		}

		return root;
	};

	/** Merges the classes of `a` and `b`; true when they were different. */
	const union = (a: number, b: number): boolean => {
		const rootA = find(a);
		const rootB = find(b);
		if (rootA === rootB) return false;
		if (rank[rootA] < rank[rootB]) parent[rootA] = rootB;
		else if (rank[rootA] > rank[rootB]) parent[rootB] = rootA;
		else {
			parent[rootB] = rootA;
			rank[rootA] += 1;
		}
		classes -= 1;

		return true;
	};

	const connected = (a: number, b: number): boolean => find(a) === find(b);

	const groups = (): number[][] => {
		const byRoot = new Map<number, number[]>();
		for (let id = 0; id < size; id += 1) {
			const root = find(id);
			const members = byRoot.get(root);
			if (members) members.push(id);
			else byRoot.set(root, [id]);
		}

		// Members were appended in ascending id order, so each class is already
		// sorted; ordering the classes by their first member makes the listing
		// stable unless a caller merges differently.
		const out = Array.from(byRoot.values()).sort((x, y) => x[0] - y[0]);

		return out;
	};

	return { find, union, connected, size: () => size, groupCount: () => classes, groups };
};

export { createUnionFind };
