export interface OrderRecord {
	readonly id: string;
	readonly total: number;
	readonly currency: string;
	readonly state: string;
	readonly createdAt: number;
	readonly updatedAt: number;
	readonly note: string;
	readonly channel: string;
}
