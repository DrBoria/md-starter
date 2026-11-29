# План: сначала архитектура (FA), потом всё остальное

Статус на 2026-11-29 03:00. Активный этап — A (настройка FA). Этапы B и C — строго по порядку
после A; внутри этапов порядок действий мой. Коммиты — после каждого сданного шага (закон 14).

## 0. Где мы сейчас

- Ветка `refactor/design-system`, HEAD `139bd68`; push не делался.
  - `2f4b037` feat(follow-architecture): блок FA — модель «сущность + дом», алиасы одной функцией,
    цепочка баррелей, закон «компонент не монтирует тему», область линта, README, тесты (81/709).
  - `139bd68` refactor(ts-modules): кодмод «импорты без `.js`» (416 файлов). Гейты по пакетам после
    кодмода НЕ перепроверены — прогон `pnpm typecheck`/`test:packages` входит в B0.
- Рабочее дерево: только `M PUBLISHING.md` (файл владельца — не трогать).
- Активный агент: FA-THEME-2 (`5125134d-…`, бриф `.artifacts/briefs/fa-theme-2.md`). Следом —
  FA-CONFIG-1 (бриф `.artifacts/briefs/fa-config-1.md`).
- Пути: все записи — `/home/legion/Documents/fun/md-starter/...`; cwd агентов — тот же. Никаких
  файлов вне `md-starter` (иначе владелец получает approve на каждую запись).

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
   styles. Всё остальное — в игнор одним списком (`ignore.ts` `IGNORE_PATHS`; его читают CLI и ESLint):
   `apps/**`, `packages/{api,native,cli,infrastructure,stylelint}/**`, `scripts/**`, `**/*.js`, `**/*.cjs`,
   `**/*.mjs`. **Стандарт скорости `pnpm lint` (тёплый индекс): 6:04, пик 4,53 ГБ** (до игнора — 6:13,
   4,58 ГБ; turbo-фаза 35 с, products-фаза 5:28, 1577 problems). Медленнее — баг, быстрее — молодец.
9. `framework.*` — пространство фактов, читаемое тем же движком запросов: react, vue (angular не расширяем),
   `framework.css.*` (css/scss/styled), `framework.tailwind.*`, `framework.test.*` (jest/vitest).
10. Тесты — vitest; тесты не тестируют ThemeProvider, если это тесты секции. `require` в тестах —
    находка как везде (правило не исключает тесты).
11. В глобальной области — только КОНСТАНТЫ (`const` + инициализатор). Любые `let`/`var` уровня модуля —
    запрещены (hidden store) → правило `no-hidden-store`. Форм `variable`/`callback` не вводить.
12. `pureFunction` — только объявленная именованная функция; всё, что `<Component onClick={() => {}} />`
    (анонимная функция-значение), — `handler`. helper, procedure и pureFunction — одно и то же: в правилах
    не разделять (сущность `procedure` удалена).
13. Неклассифицированный код в разрешённой области — баг движка или `architecture.yaml`: разбирать каждый
    случай и чинить, не advisory. barrel — файл `index.ts`/`index.tsx`, иначе папка с `index.ts`
    (`cu/{logger,evidence}/index.ts`, `eu/logger/index.ts`).
14. Коммитить после каждого сданного шага, чтобы агент не откатил работу. Дальше двигаться по фазам
    по очереди (m07146).

## 2. Этап A — настройка FA (активный)

### A1a. FA-THEME — СДАН (в `2f4b037`)
Цепочка баррелей до объявляющего файла, фасеты piece↔файл, одна функция обхода, `barrelDepth` как опция,
закон «компонент не монтирует тему» (правило `no-theme-mount-in-a-component` — 7 файлов components/sections;
`useTheme()` — 0 нарушений), `theme.read.scopeAccess` по типу `DefaultTheme`. Прогон part2: 2131 находок,
3:16, пик 2,42 ГБ.

### A1b. FA-THEME-2 — в работе (агент)
`themeProvider` только монтирующий кусок/модульный оператор (сейчас — все куски файла, 326 примеров);
barrel — один на файл (считал комментарии, 2700); объяснение +36 `place-where-it-called` (apps/cli);
подтверждение 4 файлов с `useTheme()`. После сдачи: моя проверка → коммит.

### A1c. FA-CONFIG-1 — авто после A1b (бриф готов)
Законы 11–13 в yaml/движке: убрать `procedure`, `pureFunction`/`handler` по закону 12; `no-hidden-store`;
каждый неклассифицированный кусок — разбор и фикс; каждый `index.ts`-баррель — `barrel`; `entity:` без
`children:` закрывает виды, не имена; `--files <папка>`; CSS-селектор с интерполяцией; `*.config.ts` в children
узла `utils`; `eslint.products.config.mjs` на `IGNORE_PATHS`; фасады → папки с `index.ts` (cu, eu; гейты
пакетов). Один полный прогон, паритет к part2. После сдачи: моя проверка → коммит → контрольный замер линта
(стандарт 6:04 / 4,53 ГБ).

### A2. FA-FRAMEWORK — авто после A1c (бриф `.artifacts/briefs/fa-framework.md`)
`framework.css.*` (переезд из `css.*`), `framework.tailwind.*`, `framework.test.*`; `testCode` — ИЛИ по
фактам; правила на `framework.css.*`; тесты, гейты, полный прогон с числами → коммит.

### A3. DOC — авто после A2: подробный README FA по финальному коду
Модель фактов (piece vs file, каждый фасет и смысл, пример фильтра), операторы, `$ref`/scope, `framework.*`,
баррели/`declaring`, одна функция обхода, опции правила/CLI, закрытые списки узлов, формы функций,
`no-hidden-store`, область линта → коммит.

### A4. Игнор + замер линта — СДЕЛАНО (в `2f4b037`; стандарт в законе 8)
Хвост: `apps/_template-keystone` `ci:check:code` вызывает `pnpm lint` (apps вне области — вопрос владельцу);
корневой `node_modules/.bin/eslint` — битый симлинк (`pnpm install`).

### A6. Приёмка — владелец
Свежий HTML (только разрешённые области) + таблицы «что ловится / что шум / что уходит в B» → «ок» → этап B.

## 3. Этап B — правки по списку FA (порциями, каждая — коммит)
0. B0: гейты после кодмода `139bd68` — `pnpm typecheck`, `pnpm test:packages`; поломки чинятся в первую очередь.
1. `packages/components`: 37 молекул из `atoms/*` → `molecules/*`; атомы вне дома (`molecules/Table` grid,
   `shared/modals`, `textures`); дубли `shared/report-ui`, `Containers`; `Button` тянет `Loading` (25,6 КБ);
   CSS-долг; тест-стенд; `useTheme`/`ThemeProvider` в 7 файлах (закон 4).
2. `packages/sections`: отчёт (`PairBrowser` — REPORT-2d), `CodeDiff`, `ConnectionsGraph`, `FolderStructure`;
   `styles.ts`-подчасти; `ThemeProvider` в секциях → потребитель.
3. `packages/styles`: STYLES-2 по `.artifacts/styles2/DESIGN.md` — зоны → потребители, один `zIndex`,
   системный шрифт, тесты с нуля; зоновые темы (`themes/board.ts`, `editor.ts`, `zones/*`) → потребители.
4. Продукты uu/eu/cu/fa: `let` уровня модуля → `const`/замыкание (закон 11), `require` в e2e-тестах → импорт
   исходника, eslint-долг в ноль (utils 55, cu 226, eu 212, uu 211, fa 25, components 59), пересылки-фасады,
   отчёт fa на общих компонентах, литералы.
5. README ↔ код по всем пакетам (DOC-2).

## 4. Этап C — после чистой архитектуры
`@md/lint` (eslint + stylelint; удалить `packages/eslint`, `packages/stylelint`; `PUBLISHING.md` — файл
владельца, просить разрешение) → разбиение на репозитории (`md-utils`, `md-components`, `md-sections`,
`md-styled`, `md-tsconfig`, `md-lint`, четыре инструмента) → публикация по команде «публикуй» → подключение
опубликованных версий → удаление переносов из `md-starter` самым последним. Перед публикацией: `pnpm install`
(lockfile устарел), clean untracked.

## 5. Что нужно от владельца сейчас
1. Сообщить: кодмод `139bd68` закоммичен «как есть» для сохранения работы (решение принято по m07146); гейты — B0.
2. `ci:check:code` в `apps/_template-keystone` вызывает удалённый `pnpm lint` — убрать/заменить на `tsc --noEmit`?
3. Ускорение products-фазы линта (5:28 из 6:04) — после A, без потери находок.

## 6. Фоновые мелочи (не блокируют)
INDEX-8 (чистка секций индекса), fa в `products.js`, осиротевший `next` pid 2078216, мост телефона не
выключать, ≤ 3 агентов одновременно, без `/tmp`, ничего вне `md-starter`.
