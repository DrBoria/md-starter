import styled from "styled-components";

/**
 * The switch track. It is an overlay surface with the theme's silhouette,
 * texture and muted outline; all paint comes from contract fields, so the
 * control never inspects the active theme's name.
 */
export const SwitchLabel = styled.label<{ $size?: "small" | "default" }>`
  position: relative;
  display: inline-block;
  width: calc(${({ theme }) => theme.elements.form.height} * 0.88);
  height: calc(${({ theme }) => theme.elements.form.height} * 0.48);
  cursor: pointer;
  background-color: ${({ theme }) => theme.colors.overlay};

  /*
   * One texture string per theme handed to both texture properties (README
   * §4.1, §5.3): the track keeps a noise url() or a glass blur(), whichever its
   * theme supplies, without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  /*
   * One shared mute for every muted border in the form wave: 25% of the
   * content colour over the surface matches the legacy disabled outline
   * (#374b4e on #0b0e0f) without reading a legacy palette token (§5.1).
   */
  border: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  border-radius: ${({ theme }) => theme.border.radius};
  clip-path: ${({ theme }) => theme.geometry.shape};
  transition: background-color ${({ theme }) => theme.animation.speed.slow} ${({ theme }) => theme.animation.easing.standard};

  &:hover {
    ${({ theme }) => theme.effects.interaction.hover}
  }
`;

/** The native checkbox stays hidden; its state drives the slider via CSS. */
export const SwitchInput = styled.input<{ $size?: "small" | "default" }>`
  opacity: 0;
  width: 0;
  height: 0;

  &:checked + .switch-slider {
    background-color: ${({ theme }) => theme.colors.highlighted};
  }

  &:focus + .switch-slider {
    box-shadow: ${({ theme }) => theme.shadows.section};
  }

  &:checked + .switch-slider::before {
    transform: translateX(
      calc(${({ theme }) => theme.elements.form.height} * 0.4)
    );
  }
`;

/** The moving knob; its circle is the control's own shape, not a theme value. */
export const Slider = styled.span<{ $size?: "small" | "default" }>`
  position: absolute;
  inset: 0;
  background-color: transparent;
  transition: background-color ${({ theme }) => theme.animation.speed.slow} ${({ theme }) => theme.animation.easing.standard};
  border-radius: ${({ theme }) => theme.border.radius};

  /* The Knob */
  &::before {
    position: absolute;
    content: "";
    height: calc(${({ theme }) => theme.elements.form.height} * 0.4);
    width: calc(${({ theme }) => theme.elements.form.height} * 0.4);
    left: ${({ theme }) => theme.offsets.elementContent};
    bottom: ${({ theme }) => theme.offsets.elementContent};
    background-color: ${({ theme }) => theme.colors.sectionContent};
    transition: transform ${({ theme }) => theme.animation.speed.slow} ${({ theme }) => theme.animation.easing.standard};
    border-radius: 50%;
  }
`;

/** Lays the optional labels out beside the track; owns no paint. */
export const SwitchContainer = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.offsets.betweenElements};
`;

/** Side label text sits on the section surface, so it reads sectionContent. */
export const Label = styled.span`
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${({ theme }) => theme.font.sizes.regular};
  color: ${({ theme }) => theme.colors.sectionContent};
`;
