import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

/**
 * One entry per public subpath declared in package.json `exports`.
 * Entry name MUST match the kebab-case subpath (`@md-code/components/<name>`).
 */
const libEntries: Record<string, string> = {
  // atoms
  icons: 'atoms/Icons/index.tsx',
  logo: 'atoms/Logo/index.tsx',
  avatar: 'atoms/Avatar/index.tsx',
  'code-preview': 'atoms/CodePreview/index.tsx',
  'circle-image': 'atoms/CircleImage/index.tsx',
  'wide-image': 'atoms/WideImage/index.tsx',
  'progress-bar': 'atoms/ProgressBar/index.tsx',
  tooltip: 'atoms/Tooltip/index.tsx',
  typography: 'atoms/Typography/index.ts',
  loading: 'atoms/Loading/index.tsx',
  validation: 'atoms/Validation/index.tsx',
  calendar: 'atoms/Calendar/index.tsx',
  form: 'atoms/Form/index.ts',
  'form-label': 'atoms/FormLabel/index.tsx',
  input: 'atoms/Input/index.tsx',
  radio: 'atoms/Radio/index.tsx',
  submit: 'atoms/Submit/index.tsx',
  textarea: 'atoms/Textarea/index.tsx',
  'text-checkbox': 'atoms/TextCheckbox/index.tsx',
  'div-input': 'atoms/DivInput/index.tsx',
  switch: 'atoms/Switch/index.tsx',
  toggle: 'atoms/Toggle/index.tsx',
  'conditional-wrapper': 'atoms/ConditionalWrapper/index.tsx',
  containers: 'atoms/Containers/index.tsx',
  separator: 'atoms/Separator/index.tsx',
  breadcrumbs: 'atoms/Breadcrumbs/index.tsx',
  header: 'atoms/Header/index.tsx',
  link: 'atoms/Link/index.tsx',
  pagination: 'atoms/Pagination/index.tsx',
  tabs: 'atoms/Tabs/index.tsx',
  'central-modal': 'atoms/CentralModal/index.tsx',
  'full-screen-modal': 'atoms/FullScreenModal/index.tsx',

  // molecules
  button: 'molecules/Button/index.tsx',
  badge: 'molecules/Badge/index.tsx',
  'code-view': 'molecules/CodeView/index.tsx',
  card: 'molecules/Card/index.tsx',
  carousel: 'molecules/Carousel/index.tsx',
  'status-label': 'molecules/StatusLabel/index.tsx',
  table: 'molecules/Table/index.tsx',
  'search-input': 'molecules/SearchInput/index.tsx',
  select: 'molecules/Select/index.tsx',
  'html-editor': 'molecules/HtmlEditor/index.tsx',
  'token-input-field': 'molecules/TokenInputField/index.tsx',

  // shared
  toasts: 'shared/toasts/index.tsx',
  modals: 'shared/modals/index.tsx',

  // non-component assets shipped as a module
  textures: 'textures/index.tsx',

  // shared report vocabulary (panel/badge/stat/decision/frame)
  'report-ui': 'shared/report-ui/index.ts',
};

const entry = Object.fromEntries(
  Object.entries(libEntries).map(([name, file]) => [name, resolve(rootDir, file)]),
);

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,

    lib: {
      entry,
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },

    rolldownOptions: {
      external: [
        /^react($|\/)/,
        /^react-dom($|\/)/,
        /^styled-components($|\/)/,
        // Published `@md-code/*` deps (utils + self subpaths) stay external.
        // `@md/styles` is NOT published, so it must NOT match and gets bundled.
        /^@md-code\//,
        /^prismjs($|\/)/,
        /^prism-themes($|\/)/,
        /^lucide-react($|\/)/,
        /^react-icons($|\/)/,
        /^next($|\/)/,
        /^next-image-export-optimizer($|\/)/,
        /^@uiw\/react-textarea-code-editor($|\/)/,
        /^@apollo\//,
        /^recharts($|\/)/,
      ],
      treeshake: true,
    },
  },
});
