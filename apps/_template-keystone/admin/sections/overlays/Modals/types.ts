import type { TSideBarModalData, IModalButton } from "@md-code/components/modals";
import type { ITabs, TConditionalField } from "@/admin/sections/forms/DynamicForms";

export type TSideBarModalDataKeystone = {
  type: "edit" | "dataSource" | "create" | "custom";
  listName?: string;
  id?: string;
  fieldsToRender?: string[];
  notToRenderFields?: string[];
  tabs?: ITabs;
  // TODO: make default value visible for users
  defaultValues?: Record<string, unknown>;
  conditionalFields?: TConditionalField[];
  buttons?: IModalButton[];
} & TSideBarModalData | null;
