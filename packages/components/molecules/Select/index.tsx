import React, { useEffect, useRef, useState } from "react";
import { LucideIcon } from "@md-code/components/icons";
import { Input } from "@md-code/components/input";

import {
  ClearButton,
  Container,
  Dropdown,
  DropdownItem,
  IconsContainer,
  NoOptions,
  Placeholder,
  SelectedValueWrapper,
  Separator,
} from "./styles.js";

export type TOption = {
  label: string;
  value: string | number;
};

interface SelectProps {
  options: TOption[];
  value?: TOption | null;
  onChange: (option: TOption | null) => void;
  readOnly?: boolean;
  isClearable?: boolean;
  placeholder?: string;
  isSearchable?: boolean;
}

const Select: React.FC<SelectProps> = ({
  options,
  value,
  onChange,
  isClearable = false,
  readOnly = false,
  placeholder = "Select an option",
  isSearchable = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const handleToggleDropdown = () => {
    if (readOnly) return;
    setIsOpen(!isOpen);
    setSearchTerm("");
  };

  const handleSelectOption = (option: TOption) => {
    if (readOnly) return;
    onChange(option);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!readOnly) {
      onChange(null);
      setIsOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (readOnly) return;
    switch (e.key) {
      case "ArrowDown":
        setHighlightedIndex((prev) => Math.min(prev + 1, filteredOptions.length - 1));
        break;
      case "ArrowUp":
        setHighlightedIndex((prev) => Math.max(prev - 1, 0));
        break;
      case "Enter":
        if (isOpen && filteredOptions[highlightedIndex]) {
          handleSelectOption(filteredOptions[highlightedIndex]);
        }
        break;
      case "Escape":
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  const filteredOptions = options.filter((option) =>
    option.label?.toLowerCase()?.includes(searchTerm?.toLowerCase())
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <Container ref={containerRef}>
      <SelectedValueWrapper
        onClick={handleToggleDropdown}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        $readOnly={readOnly}
      >
        {value ? value.label : <Placeholder>{placeholder}</Placeholder>}
        <IconsContainer>
          {isClearable && value && (
            <ClearButton onClick={handleClear} $readOnly={readOnly}>
              <LucideIcon name="X" />
            </ClearButton>
          )}
          <Separator />
          <span>
            {isOpen ? <LucideIcon name="ChevronUp" /> : <LucideIcon name="ChevronDown" />}
          </span>
        </IconsContainer>
      </SelectedValueWrapper>
      {isOpen && !readOnly && (
        <Dropdown>
          {isSearchable && (
            <Input
              type="text"
              value={searchTerm}
              onKeyDown={handleKeyDown}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
              placeholder="Search..."
            />
          )}
          {filteredOptions?.length ? (
            filteredOptions.map((option, index) => (
              <DropdownItem
                key={option.value}
                $highlighted={highlightedIndex === index}
                onClick={() => handleSelectOption(option)}
                onMouseEnter={() => setHighlightedIndex(index)}
              >
                {option.label}
              </DropdownItem>
            ))
          ) : (
            <NoOptions>No options found</NoOptions>
          )}
        </Dropdown>
      )}
    </Container>
  );
};

export { Select };
export default Select;
