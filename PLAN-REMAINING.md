# План: сначала архитектура (FA), потом всё остальное

Статус на 2026-11-29 01:15. Единственный активный этап — A (настройка FA). Всё остальное — строго после
приёмки A владельцем. Порядок внутри этапов ниже — это порядок моих действий; ничего из него не делается
без команды владельца, кроме помеченных «авто».

## 0. Где мы сейчас

- Ветка `refactor/design-system`, HEAD `c603be8`. Коммитов после него нет; push не делался.
- **Незакоммичено в рабочем дереве:**
  1. 602 файла `packages/**` — замена импортов без `.js` (этап B TS-MODULES, прерван). Ждёт решения
     владельца: довести гейты и закоммитить / откатить `git checkout -- packages PUBLISHING.md`.
  2. Блок FA (не коммитится до команды): `architecture.yaml`, движок `packages/follow-architecture`
     (алиасы одной функцией; в работе — цепочка баррелей, фасеты piece↔файл, единый обход файла),
     README FA, тесты fa (77 файлов / 672), вёрстка отчёта FA, `report/user-report/**`.
  3. Служебное: `.artifacts/**` (брифы, логи, снимки), `.serena/`, `reports/`, stray-файлы `cu`, `0` в корне —
     перед коммитом в `.gitignore` или удалить.
- Активный агент: FA-THEME (id прогона `fad211d2-5f25-4c65-be8b-aa41cab45183`), бриф `.artifacts/briefs/fa-theme.md`.

## 1. Законы владельца (действуют, менять только по его слову)

1. FA — арбитр архитектуры. Ни нового кода, пока FA не настроен: каждый закон владельца = сущность + дом +
   разрешение или правило; ложные срабатывания закрыты или объяснены.
2. Никаких дублей: перед созданием файла — инвентаризация (grep/FA); похожее есть — расширяем.
3. Порция → FA по папке → глаза на файлах → коммит. Порция = папка или экран; агент получает точное размещение.
4. Тему объявляет потребитель. В `@md/styles` — контракт, референсные темы, провайдер, хелперы.
   `ThemeProvider` импортирует только потребитель (uu/eu/cu/fa `report/user-report/src/main.tsx`, apps,
   `styles/ThemeProviderWrapper.tsx`, `styles/GlobalStyles.ts`, `native/ThemeProviderNative.tsx`).
   В components/sections — только `styled.div\`${theme => …}\`` и `useTheme()` внутри компонента.
   Отслеживается через TS: `declare module "styled-components" { DefaultTheme extends ThemeInterface }`.
5. Компоненты: atoms — неделимое; molecules — атомы + логика; sections — молекулы + логика/запросы.
   1 файл = 1 компонент. FA ≤ 200 строк, ≤ 7 файлов в папке. Tailwind запрещён везде.
6. Aliases — одна функция для четырёх мест (резолвер, nodes, `where`/`ignore` правил, фильтры сущностей).
7. Настройки инструмента — НЕ в `architecture.yaml`: ESLint-опции правила (`config-options.ts`) и CLI-флаги.
8. Линт анализирует ТОЛЬКО: cu, eu, fa, uu, utils, tsconfig, lint (`packages/eslint`), sections, components,
   styles. Всё остальное — в игнор (тот же список — в `architecture.yaml` `ignore:`, его читают CLI и ESLint):
   `apps/**`, `packages/{api,native,cli,infrastructure,stylelint}/**`, `scripts/**`, корневые `*.js/*.mjs/*.json`.
   Скорость линта: замер «до» игнора (прогон part2) → игнор → замер «после» = стандарт; медленнее — баг.
9. `framework.*` — пространство фактов, читаемое тем же движком запросов: react, vue (angular не расширяем),
   `framework.css.*` (css/scss/styled), `framework.tailwind.*`, `framework.test.*` (jest/vitest).
10. Тесты — vitest; тесты не тестируют ThemeProvider, если это тесты секции.

## 2. Этап A — настройка FA (активный)

### A1. FA-THEME — в работе (агент)
- Часть 1: именованный импорт через баррель доводится до объявляющего файла (`entities/ast/export-chain.ts`,
  факт `imports[].declaring`, ребро делится по объявляющим файлам — `entities/kinds.ts`); глубина —
  опция `barrelDepth` (ESLint-опция правила + `--barrel-depth`, default 8), в yaml ничего нет.
- Фасеты `imports`/`exports` piece-кандидата читаются из его файла (`entities/queries.ts` `FILE_KEYS`).
- ОДНА функция обхода файла вместо трёх ручных копий (`pipeline-facts.ts`, `code-entities/project.ts`,
  `report/user-report/data/entity-examples.ts`); отчётные карточки и editor/eslint-путь её вызывают.
- Карточки: molecule (importMap → `framework.links`), themeProvider (фасет), pureFunction (порядок раньше
  procedure), barrel (infer), дедупликация кандидатов.
- Часть 2: `themeProvider.import/call.where → [themeProvider, barrel, testCode]`; `theme.read.scopeAccess` —
  styled-колбэк по типу параметра `DefaultTheme`, `useTheme()` только внутри компонента; infer themeProvider по
  реальному модулю. ESLint-проверка двух режимов. README — новые факты по существу.
- Моя проверка после сдачи: vitest fa, ESLint-режим, HTML part1/part2 до/после, `exampleCount` 26 сущностей,
  паритет к round4 (`.artifacts/orch/fa/round4-overview.html`: 2113 находок, 171 с, 2,44 ГБ).

### A2. FA-FRAMEWORK — авто после A1 (бриф `.artifacts/briefs/fa-framework.md`)
`framework.css.*` (переезд из `css.*`), `framework.tailwind.*`, `framework.test.*`; `testCode` — ИЛИ по фактам
(тест без `.test.` в имени — testCode; `import type { Mock }` — нет); правила на `framework.css.*`; тесты, гейты,
полный прогон с числами.

### A3. DOC — авто после A1: подробный README FA по финальному коду
Модель фактов (piece vs file, каждый фасет и смысл, пример фильтра), операторы, `$ref`/scope, `framework.*`,
баррели/`declaring`, одна функция обхода и её контекст, опции правила/CLI, закрытые списки узлов, «что где лежит».

### A4. Игнор + замер линта — авто после A1 (закон 8)
Прогон part2 = замер «до». Добавить `ignore:` в yaml (список из закона 8), убрать `lint`/`lint:fix` из `native`
и 4 apps. Замер `pnpm lint` «после» → записать стандарт (время, пик памяти) в этот файл.

### A5. Хвост движка — по решению владельца (вопросы в §5)
- `--files <папка>` даёт пустой отчёт; CSS-селектор с интерполяцией; кандидаты-комментарии; варианты в
  `styled(...${css}…)`; шум `proper-values` на `status?.[…]` — баги, чинятся без решения.
- «not an entry» на легальных `atoms/Logo/index.tsx`, `molecules/Button/index.tsx` — похоже на баг движка
  (проверить до показа владельцу).
- Формы `callback`/`variable`, `barrel-named-index` для именованных фасадов (`cu/logger.ts`, `evidence.ts`),
  `no-require` в тестах, `no-name-repeats` — ждут решения (§5).

### A6. Приёмка — владелец
Свежий HTML (только разрешённые области), решения по §5, «ок» → коммит блока FA по команде → этап B.

## 3. Этап B — правки по списку FA (порциями, каждая — коммит)
1. `packages/components`: 37 молекул из `atoms/*` → `molecules/*`; атомы вне дома (`molecules/Table` grid,
   `shared/modals`, `textures`); дубли `shared/report-ui`, `Containers`; `Button` тянет `Loading` (25,6 КБ);
   CSS-долг; тест-стенд.
2. `packages/sections`: отчёт (`PairBrowser` — REPORT-2d), `CodeDiff`, `ConnectionsGraph`, `FolderStructure`;
   `styles.ts`-подчасти.
3. `packages/styles`: STYLES-2 по `.artifacts/styles2/DESIGN.md` — зоны → потребители, один `zIndex`,
   системный шрифт, тесты с нуля.
4. Продукты uu/eu/cu/fa: отчёт fa на общих компонентах, eslint-долг в ноль, литералы.
5. README ↔ код по всем пакетам (DOC-2).

## 4. Этап C — после чистой архитектуры
`@md/lint` (eslint + stylelint; удалить `packages/eslint`, `packages/stylelint`; `PUBLISHING.md` — файл
владельца, просить разрешение) → разбиение на репозитории (`md-utils`, `md-components`, `md-sections`,
`md-styled`, `md-tsconfig`, `md-lint`, четыре инструмента) → публикация по команде «публикуй» → подключение
опубликованных версий → удаление переносов из `md-starter` самым последним. Перед публикацией: `pnpm install`
(lockfile устарел), clean untracked.

## 5. Что нужно от владельца сейчас
1. Решение по 602 файлам замены импортов: довести гейты и закоммитить / откатить.
2. Вопросы с примерами кода (отдельным сообщением, только по разрешённым областям): формы `callback`/`variable`;
   именованные фасады vs `barrel-named-index`; `no-require` в тестах; `no-name-repeats-its-neighbours` (402 в
   packages); неклассифицированные куски — находки или advisory.

## 6. Фоновые мелочи (не блокируют)
INDEX-8 (чистка секций индекса), `lint:products` 4:25 / 3,3 ГБ, fa в `products.js`, осиротевший `next` pid
2078216, мост телефона не выключать, ≤ 3 агентов одновременно, без `/tmp`, ничего вне `md-starter`.
