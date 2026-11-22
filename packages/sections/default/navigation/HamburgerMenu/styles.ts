import styled from "styled-components";

/** The off-canvas sidebar: fixed to the right, width animated by `$isOpen`. */
export const SidebarContainer = styled.div<{ $isOpen: boolean }>`
  position: fixed;
  top: 0;
  width: ${({ $isOpen, theme }) => ($isOpen ? theme.elements.sidebar.width : 0)};
  height: 100%;
  right: 0;
  background-color: ${({ theme }) => theme.colors.section};
  overflow-x: hidden;
  transition: 0.3s;
  display: flex;
  flex-direction: column;
  padding-top: ${({ theme }) => theme.offsets.elementContent};
  z-index: ${({ theme }) => theme.zIndex.overlay};
`;

/** The trigger button: a fixed glyph in the section content colour. */
export const HamburgerButton = styled.button`
  position: fixed;
  top: ${({ theme }) => `calc(${theme.offsets.elementContent} / 2 + ${theme.elements.icons.height})`} ;
  right: ${({ theme }) => theme.offsets.elementContent};
  font-size: ${({ theme }) => theme.elements.icons.height};
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.sectionContent};
  cursor: pointer;
  z-index: ${({ theme }) => theme.zIndex.navigationElement};
`;

/** The click-away overlay that closes the sidebar; inert while it is closed. */
export const Overlay = styled.div<{ $isOpen: boolean }>`
  display: ${({ $isOpen }) => ($isOpen ? 'block' : 'none')};
  position: fixed;
  top: 0;
  right: 0;
  width: 100%;
  height: 100%;
  background-color: transparent;
  z-index: ${({ theme }) => theme.zIndex.overlay};
`;
