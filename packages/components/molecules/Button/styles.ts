import styled, { css } from "styled-components";
import type { ButtonSize, ButtonTone, ButtonWeight } from "./index.js";

/**
 * The button surface. Weight picks the colour pair (contract tones or a status
 * key), size picks spacing/typography; the rest is read from the theme
 * contract only, so the button stays theme-agnostic.
 */
export const StyledButton = styled.button<{
    $tone: ButtonTone;
    $weight: ButtonWeight;
    $size: ButtonSize;
    $fullWidth?: boolean;
}>`
  display: flex;
  align-items: center;
  justify-content: center;
  /* Structural anchor for geometry.imprint, which the theme places into ::after. */
  position: relative;
  border: none;
  cursor: pointer;
  ${({ $fullWidth }) => $fullWidth && css`width: 100%;`}
  height: ${({ theme }) => theme.elements.form.height};
  ${({ $size, theme }) => $size !== "icon" && css`gap: ${theme.offsets.betweenElements};`}

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  ${(props) => {
        const { theme, $tone: tone, $weight: weight, $size: size } = props;

        // Стили для веса кнопки
        let weightStyles = css`/* empty */`;
        // `active`/`passive` are the two contract tones; every other tone is a
        // key of the application's open status map, falling back to the zone.
        const tonePair = (() => {
            if (tone === "active") {
                return { background: theme.colors.highlighted, content: theme.colors.highlightedContent };
            }
            if (tone === "passive") {
                return { background: theme.colors.section, content: theme.colors.sectionContent };
            }
            return theme.colors.status?.[tone] ?? {
                background: theme.colors.section,
                content: theme.colors.sectionContent,
            };
        })();

        const color = tonePair.background;
        const colorText = tonePair.content;

        switch (weight) {
            case "bold":
                weightStyles = css`
          background-color: ${color};
          color: ${colorText};
        `;
                break;
            case "outline":
            case "hollow":
                weightStyles = css`
          border: ${theme.border.size} solid ${colorText};
          background-color: transparent;
          color: ${colorText};
        `;
                break;
            case "light":
                weightStyles = css`
          background-color: transparent;
          color: ${colorText};
        `;
                break;
            case "link":
                weightStyles = css`
          background-color: transparent;
          color: ${colorText};
          text-decoration: underline;
        `;
                break;
            case "none":
                weightStyles = css`
          background-color: transparent;
          color: inherit;
        `;
                break;
            default:
                weightStyles = css`
          background-color: ${color};
          color: ${colorText};
        `;
        }

        let sizeStyles = css`/* empty */`;

        switch (size) {
            case "small":
                sizeStyles = css`
          padding: ${theme.offsets.elementContent};
          font-size: ${theme.font.sizes.small};
        `;
                break;
            case "medium":
                sizeStyles = css`
          padding: ${theme.offsets.elementContent};
          font-size: ${theme.font.sizes.regular};
        `;
                break;
            case "large":
                sizeStyles = css`
          padding: ${theme.offsets.section};
          font-size: ${theme.font.sizes.regular};
        `;
                break;
            case "icon":
                sizeStyles = css`
          padding: ${theme.offsets.elementContent};
          width: ${theme.elements.icons.width};
          height: ${theme.elements.icons.height};
        `;
                break;
            default:
                sizeStyles = css`
          padding: ${theme.offsets.elementContent};
          font-size: ${theme.font.sizes.regular};
        `;
        }

        return css`
      ${weightStyles}
      ${sizeStyles}

      /*
       * Everything below is read from theme-contract fields only. The Button
       * never inspects the active theme's name, so any theme that supplies
       * geometry/effects/font values renders correctly — a custom theme gets
       * these decorations for free. The former depth/glow scales collapse into
       * the resting section shadow plus one weak accent glow derived from the
       * highlighted colour (README §5.3): glow is a shadow in the accent colour,
       * not a stored scale.
       */
      border-radius: ${theme.border.radius};
      clip-path: ${theme.geometry.shape};
      /*
       * effects.texture is ONE string per theme (README §4.1, §5.3): a paper/
       * noise theme supplies a url() that is legal only in background-image;
       * a glass theme supplies blur() that is legal only in backdrop-filter.
       * The Button must stay theme-agnostic (no theme-name gates), so the same
       * value is handed to BOTH properties. Each property independently keeps
       * the value it understands and ignores the other: blur(10px) in
       * background-image computes to none, and the noise url() left in
       * backdrop-filter is visually inert (verified in Chromium: a render is
       * byte-identical to backdrop-filter none). Every theme therefore
       * textures the surface through its own property without a name check.
       */
      background-image: ${theme.effects.texture};
      backdrop-filter: ${theme.effects.texture};
      box-shadow: ${theme.shadows.section}, 0 0 10px color-mix(in srgb, ${theme.colors.highlighted} 20%, transparent);
      font-family: ${theme.font.family.text};
      /* Typographic role comes from the theme (README §4.2, §5.5, §6): viking
       * paints its text uppercase at 700, liquidGlass sentence-case at 400. */
      font-weight: ${theme.font.weight.text};
      text-transform: ${theme.font.transform.text};
      letter-spacing: ${theme.font.spacing};

      /*
       * geometry.imprint is theme DATA, not component code (README §5.4, §6):
       * a ready CSS fragment the theme builds from its own silhouette/colour/
       * border values — viking's engraved accent outline, liquidGlass's glass
       * frame. The Button only attaches it to ::after; it never constructs it
       * or branches on a theme name, so any theme gets its own imprint for free.
       * The position: relative on the base rule anchors this pseudo-element.
       */
      &::after {
        ${theme.geometry.imprint}
      }

      /*
       * States belong to the theme (README §4.3): the Button only attaches the
       * interaction fragments and owns no motion values of its own.
       */
      &:hover {
        ${theme.effects.interaction.hover}
      }
      &:active {
        ${theme.effects.interaction.active}
      }
      &:focus-visible {
        ${theme.effects.interaction.focus}
      }
    `;
    }}
`;
