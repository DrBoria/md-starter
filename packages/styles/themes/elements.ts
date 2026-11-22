import type { ThemeInterface } from './types.js';

const elements = {
    header: {
        height: 'var(--height-header)',
    },
    form: {
        height: '50px',
        minWidth: 'var(--min-width-form)',
    },
    icons: {
        height: '20px',
        width: '20px',
        radius: '10px',
    },
    modal: {
        width: 'var(--modal-width)',
        height: 'var(--modal-height)',
    },
    sidebar: {
        width: 'var(--sidebar-width)',
        collapsedWidth: '64px',
    },
} satisfies ThemeInterface['elements'] & {
    sidebar: { width: string; collapsedWidth: string };
};

export default elements;
