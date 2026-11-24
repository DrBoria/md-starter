import { Shared } from "./shared";
import { Shared as RenamedShared } from "./shared";
import * as shared from "./shared";

// Three spellings of ONE imported type: the plain name, a renamed import, and a
// qualified name. Text comparison sees three different aliases; the resolved
// declaration sees one type.
export type SharedAlias = Shared;
export type SharedAliasRenamed = RenamedShared;
export type SharedAliasQualified = shared.Shared;
