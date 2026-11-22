import React, { useState } from 'react';

import { HamburgerButton, Overlay, SidebarContainer } from './styles.js';

/**
 * The navigation section: a fixed hamburger button that slides an off-canvas
 * sidebar in from the right, with a click-away overlay that closes it.
 */
const HamburgerMenu: React.FC = () => {
  const [$isOpen, setIsOpen] = useState(false);

  const toggleSidebar = () => setIsOpen(!$isOpen);

  return (
    <>
      <HamburgerButton onClick={toggleSidebar} aria-label="Toggle Sidebar">
        {$isOpen ? '✕' : '☰'}
      </HamburgerButton>

      <Overlay $isOpen={$isOpen} onClick={toggleSidebar} />

      <SidebarContainer $isOpen={$isOpen}>


      </SidebarContainer>
    </>
  );
};

export { HamburgerMenu };
