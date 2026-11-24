import React from "react";
import { Loader } from "@md-code/components/loading";
import type { StatusKeyOf } from "@md/styles";
import type { DefaultTheme } from "styled-components";
import { StateContainer, StatusDot } from "./styles.js";

/**
 * Legacy `state` vocabulary mapped to the closest contract status key. The key
 * is looked up in the nearest theme's `colors.status` map; a theme that does not
 * declare it falls back to its section pair, so the component stays
 * theme-agnostic (README §3.4). `processing`/`queued` also turn on the loader.
 */
const LEGACY_STATES = {
  not_calculated: { label: "Not Calculated", status: "neutral" },
  queued: { label: "Processing", status: "pending" },
  processing: { label: "Processing", status: "pending" },
  failed: { label: "Failed", status: "failed" },
  success: { label: "Success", status: "success" },
} as const;

export type LegacyStateValue = keyof typeof LEGACY_STATES;

export interface StatusLabelProps<TTheme extends DefaultTheme = DefaultTheme> {
  /** Text shown next to the dot. */
  label?: string;
  /**
   * Any key of the current theme's `colors.status` map (README §3.4). Legal keys
   * come from `DefaultTheme`; the library default is the open `string`.
   */
  $status?: StatusKeyOf<TTheme>;
  isLoading?: boolean;
  /** Legacy convenience: resolves a known state to a `$status` key and label. */
  state?: LegacyStateValue | string;
}

/**
 * A status badge: a dot plus a label whose colours are resolved from the
 * current theme's status map (README §3.4).
 */
export const StatusLabel = <TTheme extends DefaultTheme = DefaultTheme>({
  label,
  $status,
  isLoading,
  state,
}: StatusLabelProps<TTheme>) => {
  const legacy = state ? LEGACY_STATES[state as LegacyStateValue] : undefined;

  let finalLabel = label;
  let finalStatus = $status;
  let finalLoading = isLoading;

  if (state && legacy) {
    if (finalLabel === undefined) finalLabel = legacy.label;
    if (finalStatus === undefined) finalStatus = legacy.status as StatusKeyOf<TTheme>;
    if (state === "queued" || state === "processing") finalLoading = true;
  } else if (state && finalLabel === undefined) {
    finalLabel = state;
  }

  return (
    <StateContainer $status={finalStatus}>
      {finalLoading ? (
        <Loader $size="small" />
      ) : (
        <StatusDot className="status-dot" />
      )}
      <span>{finalLabel || "Unknown"}</span>
    </StateContainer>
  );
};

