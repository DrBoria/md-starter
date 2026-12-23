// The admin's OWN types: the shapes its screens, forms and data-mapping helpers
// pass around. They describe THIS app's data, not the design system, so they live
// with the app instead of a package every other app would have to depend on.
import type { BaseListTypeInfo } from "@keystone-6/core/types";
import type { GraphQLError } from "graphql";

/** One option of a select: what the reader sees and what the server receives. */
export interface IOption {
	label: string;
	value: string | number;
}

/** A list item as the cells receive it, `__typename` included. */
export interface IGraphQLObject {
	id: string;
	created_at: Date | string;
	__typename: string;
	[key: string]: unknown;
}

/** The session a request carries: who is asking, for which list, for which item. */
export interface TSession {
	listKey: BaseListTypeInfo["key"];
	itemId: string;
	data: {
		id: string;
		createdAt: string;
		role: {
			id: string;
			name: string;
		};
		organization?: {
			id: string;
		};
	};
}

/** What a form field's mutation returned: a value, or the errors that stopped it. */
export type TValue = Record<
	string,
	{ kind: "error"; errors: readonly [GraphQLError, ...GraphQLError[]] } | { kind: "value"; value: unknown }
>;
