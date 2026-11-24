// One shared shape. Anything that only renames it is a USAGE of this type.
export interface Shared {
	id: string;
	label: string;
	count: number;
}
