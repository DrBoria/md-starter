import React from "react";

import { EmptyBox } from "./styles";

/**
 * The placeholder a list or a filtered table shows instead of rows: one quiet
 * line in the zone's faint chrome ink. It carries no state and no control — the
 * caller says what is missing.
 */
export const Empty = ({ children }: { children?: React.ReactNode }) => <EmptyBox>{children}</EmptyBox>;
