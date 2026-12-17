export interface StreamEvents {
	readonly id: string;
	readonly kind: string;
	readonly at: number;
	readonly source: string;
	readonly payload: string;
	readonly retries: number;
	readonly durable: boolean;
	readonly partition: number;
	readonly offset: number;
	readonly headers: string;
}
