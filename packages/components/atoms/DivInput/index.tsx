import type {
  ChangeEvent,
  CSSProperties,
  KeyboardEvent
} from "react";
import React, {
  useEffect,
  useRef,
  useState,
} from "react";
import styled from "styled-components";

// Высота из темы через CSS-переменную или напрямую
// Обертка для инпута
const InputWrapper = styled.div`
  width: 100%;
  height: ${({ theme }) => theme.elements.form.height};
  position: relative;
`;

// Контейнер для редактируемого инпута
const StyledInputContainer = styled.div<{ $isFocused: boolean }>`
  position: absolute;
  overflow-x: hidden;
  width: 100%;
  padding: ${({ theme }) => theme.offsets.elementContent};
  border-radius: ${({ theme }) => theme.border.radius};

  /*
   * The same sunken-field treatment as Input/Textarea: no box border, only an
   * underline derived from sectionContent (no disabled pair, README §5.1),
   * the overlay surface and the theme's silhouette/shadow.
   */
  border: none;
  border-bottom: ${({ theme }) => theme.border.size} solid
    color-mix(in srgb, ${({ theme }) => theme.colors.sectionContent} 25%, transparent);
  font-size: ${({ theme }) => theme.font.sizes.regular};
  font-family: ${({ theme }) => theme.font.family.text};
  box-sizing: border-box;
  background-color: ${({ theme }) => theme.colors.overlay};
  /*
   * effects.texture is one string per theme (README §4.1, §5.3): noise themes
   * supply a url() for background-image, glass themes supply blur() for
   * backdrop-filter. The field cannot know which theme is active, so it hands
   * the value to BOTH properties; each property keeps only the value it
   * understands and ignores the other (blur() in background-image computes to
   * none, and url() left in backdrop-filter is visually inert — verified in
   * Chromium). Both themes therefore texture the field without a name check.
   */
  background-image: ${({ theme }) => theme.effects.texture};
  backdrop-filter: ${({ theme }) => theme.effects.texture};
  clip-path: ${({ theme }) => theme.geometry.shape};
  box-shadow: ${({ theme }) => theme.shadows.section};
  color: ${({ theme }) => theme.colors.sectionContent};
  outline: none;
  transition: border-color ${({ theme }) => theme.animation.speed.normal} ${({ theme }) => theme.animation.easing.standard};
  cursor: text;
  white-space: nowrap;

  /*
   * Focus is a state (README §4.3): the accent may paint text, caret and the
   * underline. theme.effects.interaction.focus adds the theme's glow.
   */
  ${({ $isFocused, theme }) => $isFocused && `
    ${theme.effects.interaction.focus}
    color: ${theme.colors.highlighted};
    caret-color: ${theme.colors.highlighted};
    border-bottom-color: ${theme.colors.highlighted};
  `}

  /* Стили плейсхолдера */
  &:empty::before {
    content: attr(data-placeholder);
    color: ${({ theme }) => theme.colors.sectionContent};
    opacity: 0.5;
  }

  /* Маскировка пароля */
  &.password {
    -webkit-text-security: disc;
    appearance: textfield;
    user-select: text;
  }
`;

interface InputFieldProps {
  value?: string | string[];
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  id?: string;
  type?: "text" | "password";
  autoFocus?: boolean;
  placeholder?: string;
  autoComplete?: string;
  style?: CSSProperties;
  className?: string;
  readOnly?: boolean;
}

const InputField: React.FC<InputFieldProps> = ({
  id,
  value = "",
  type = "text",
  autoFocus,
  onChange,
  onKeyDown,
  placeholder,
  style,
  readOnly,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLDivElement>(null);

  const handleInput = () => {
    const inputValue = inputRef.current?.textContent || "";
    if (onChange)
      onChange({
        target: { value: inputValue },
      } as ChangeEvent<HTMLInputElement>);
  };

  const handleFocus = () => {
    setIsFocused(true);
  };

  const handleBlur = () => {
    setIsFocused(false);
  };

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (inputRef.current && inputRef.current.textContent !== value) {
      inputRef.current.textContent = (value as string) || "";
    }
  }, [value]);

  return (
    <InputWrapper>
      <StyledInputContainer
        id={id}
        ref={inputRef}
        role="textbox"
        contentEditable={!readOnly}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        spellCheck={false} // Отключаем проверку орфографии для пароля
        className={type === "password" ? "password" : ""}
        onInput={handleInput}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        $isFocused={isFocused}
        style={style}
      />
    </InputWrapper>
  );
};

export { InputField as DivInput };
