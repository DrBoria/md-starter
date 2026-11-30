import type { BaseListTypeInfo } from "@keystone-6/core/types";
import type { GraphQLError } from "graphql";
import type { StatusCodes } from "http-status-codes";

export interface IGraphQLObject {
  id: string;
  created_at: Date | string;
  __typename: string;
  [key: string]: unknown;
}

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
      kind?: string;
    };
  };
}

export type TOperation = (baseArgs: {
  session?: TSession;
  item?: BaseListTypeInfo["item"];
}) => boolean | Promise<boolean>;

export interface TError extends Error {
  code?: StatusCodes;
  statusCode?: StatusCodes;
  errorMessage: string;
}

export interface IPrismaError {
  extensions: {
    code: "string";
    debug: "string";
  };
  message: "Prisma error";
}

export interface IOption {
  label: string;
  value: string | number;
}

export type TValue = Record<
  string,
  | { kind: "error"; errors: readonly [GraphQLError, ...GraphQLError[]] }
  | { kind: "value"; value: unknown }
>;

import type { TSideBarModalData, IModalButton } from "@md-code/components/modals";
import type { ITabs, TConditionalField } from "@/admin/sections";

export type TSideBarModalDataKeystone = {
  type: "edit" | "create" | "custom";
  listName?: string;
  id?: string;
  fieldsToRender?: string[];
  notToRenderFields?: string[];
  tabs?: ITabs;
  defaultValues?: Record<string, unknown>;
  conditionalFields?: TConditionalField[];
  buttons?: IModalButton[];
} & TSideBarModalData | null;

