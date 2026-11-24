import React from "react";
import type { IconName } from "@md-code/components/icons";
import { LucideIcon } from "@md-code/components/icons";
import { Loader } from "@md-code/components/loading";
import type { StatusKeyOf } from "@md/styles";
import type { DefaultTheme } from "styled-components";
import { StyledButton } from "./styles.js";

export type ButtonSize = "small" | "medium" | "large" | "icon";
export type ButtonWeight =
  | "bold"
  | "hollow"
  | "outline"
  | "light"
  | "none"
  | "link";
/**
 * `active` and `passive` are the two contract tones (highlighted / section
 * pairs). Any other value is a key of the current theme's `colors.status` map:
 * the theme defines what `negative` means, the component only looks it up
 * (README §3.4). `TTheme` defaults to the open `DefaultTheme`, so the library
 * compiles standalone; the consuming app narrows it by augmenting
 * `styled-components` `DefaultTheme`.
 */
export type ButtonTone<TTheme extends DefaultTheme = DefaultTheme> =
  | "active"
  | "passive"
  | StatusKeyOf<TTheme>;

export interface ButtonProps<TTheme extends DefaultTheme = DefaultTheme>
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  $fullWidth?: boolean;
  /* Legacy props support */
  icon?: IconName;
  iconPosition?: "left" | "right";

  /* New props */
  iconLeft?: IconName;
  iconRight?: IconName;

  text?: string;
  isLoading?: boolean;
  children?: React.ReactNode;
  tone?: ButtonTone<TTheme>;
  weight?: ButtonWeight;
  size?: ButtonSize;
}

const Button = <TTheme extends DefaultTheme = DefaultTheme>({
  icon,
  iconPosition = "left",
  iconLeft,
  iconRight,
  text,
  isLoading = false,
  children,
  disabled = false,
  className,
  size = "medium",
  tone = "active",
  weight = "bold",
  $fullWidth = false,
  ...props
}: ButtonProps<TTheme>) => {
  const hasContent = Boolean(text || children);

  // Resolve icons: favor new props, fallback to legacy
  const resolvedIconLeft = iconLeft || (icon && iconPosition === "left" ? icon : undefined);
  const resolvedIconRight = iconRight || (icon && iconPosition === "right" ? icon : undefined);

  // Auto-detect icon mode if no content
  const isIconOnly = (resolvedIconLeft || resolvedIconRight) && !hasContent && !isLoading;
  const effectiveSize = isIconOnly ? "icon" : size;

  return (
    <StyledButton
      className={className}
      $tone={tone}
      $weight={weight}
      $size={effectiveSize}
      $fullWidth={$fullWidth}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && <Loader />}
      {!isLoading && resolvedIconLeft && (
        <LucideIcon name={resolvedIconLeft} />
      )}
      {hasContent && (
        <span>
          {text}
          {children}
        </span>
      )}
      {!isLoading && resolvedIconRight && (
        <LucideIcon name={resolvedIconRight} />
      )}
    </StyledButton>
  );
};

export { Button };

