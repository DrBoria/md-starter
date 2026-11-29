# План: сначала архитектура (FA), потом всё остальное

Статус на 2026-11-29 13:35. Этап A — настроен, ждёт приёмки владельца (A6). Этапы B и C — строго по порядку
после A; внутри этапов порядок действий мой. Коммиты — после каждого сданного шага (закон 14).

## 0. Где мы сейчас

- Ветка `refactor/design-system`, HEAD `cd48509`; push не делался.
  - `2f4b037` feat(follow-architecture): блок FA — модель «сущность + дом», алиасы одной функцией,
    цепочка баррелей, закон «компонент не монтирует тему», область линта, README, тесты.
  - `139bd68` refactor(ts-modules): кодмод «импорты без `.js`» (416 файлов).
  - `47a6863` FA-THEME-2 (themeProvider = монтирующий кусок; barrel один на файл; `theme.read` 0).
  - `fd05e4c` chore: registry `emit-types.mjs`.
  - `40bce81` FA-CONFIG-1: законы 11–13 в yaml/движке (`no-hidden-store`, формы, kinds-only узлы, фасады).
  - `cbc5765` FA-CONFIG-2: сущности `class`/`entry point`, barrel с default, долг линта движка.
  - `d5aef86` docs(plan); `52f12a7` fix(lint): products-конфиг = один список игнора, `lint` ждёт сборки fa.
  - `46c7e2f` FA-FRAMEWORK (`framework.css/tailwind/test.*`, `piece-forms.ts`).
  - `3b43bc1` FA-DOC: README FA по коду (1429 строк, `tests/readme.test.ts` 43/43).
  - `b324640` FA-SPEED: products-фаза 5:09, линт 5:32 / 1,55 ГБ; CLI 2:09 / 1,9 ГБ.
  - `68c63af` docs(plan): A2/A3/A5 сданы, A6 ждём.
  - `cd48509` FA-GRAPH: граф сущностей рисует наблюдаемые связи; читаемая раскладка (A7).
- Рабочее дерево: только `M PUBLISHING.md` (файл владельца — не трогать).
- B0 — ЗЕЛЁНЫЙ: `pnpm typecheck` 19/21 (только `@md/native` TS5101 — предсуществующее),
  `turbo run test --filter './packages/*' --concurrency=1` 20/20 (utils 224, sections 344 → 359, uu 364,
  cu 194, eu 406, fa 716 → 755).
- Активных агентов нет. A6: отчёт владельцу (HTML `reports/architecture/overview.html` от 13:14: 1070 находок,
  1610 файлов; живой мост `http://127.0.0.1:4317/` — `.artifacts/orch/fa/browser/server.mjs`, команды `cmd.mjs`)
  → «ок» → этап B.
- Пути: все записи — `/home/legion/Documents/fun/md-starter/...`; cwd агентов — тот же. Никаких
  файлов вне `md-starter` (иначе владелец получает approve на каждую запись).

## 1. Законы владельца (действуют, менять только по его слову)

1. FA — арбитр архитектуры. Ни нового кода, пока FA не настроен: каждый закон владельца = сущность + дом +
   разрешение или правило; ложные срабатывания закрыты или объяснены.
2. Никаких дублей: перед созданием файла — инвентаризация (grep/FA); похожее есть — расширяем.
3. Порция → FA по папке → глаза на файлах → коммит. Порция = папка или экран; агент получает точное размещение.
4. Тему объявляет потребитель. В `@md-code/styles` — контракт, референсные темы, провайдер, хелперы.
   `ThemeProvider` импортирует только потребитель (uu/eu/cu/fa `report/user-report/src/main.tsx`, apps,
   `styles/ThemeProviderWrapper.tsx`, `styles/GlobalStyles.ts`, `native/ThemeProviderNative.tsx`).
   В components/sections — только `styled.div\`${theme => …}\`` и `useTheme()` внутри компонента.
   Отслеживается через TS: `declare module "styled-components" { DefaultTheme extends ThemeInterface }`.
5. Компоненты: atoms — неделимое; molecules — атомы + логика; sections — молекулы + логика/запросы.
   1 файл = 1 компонент. FA ≤ 200 строк, ≤ 7 файлов в папке. Tailwind запрещён везде.
6. Aliases — одна функция для четырёх мест (резолвер, nodes, `where`/`ignore` правил, фильтры сущностей).
7. Настройки инструмента — НЕ в `architecture.yaml`: ESLint-опции правила (`config-options.ts`) и CLI-флаги.
8. Линт анализирует ТОЛЬКО: cu, eu, fa, uu, utils, tsconfig, lint (`packages/eslint`), sections, components,
   styles. Всё остальное — в игнор одним списком (`ignore.ts` `IGNORE_PATHS`; его читают CLI, ESLint-правило и
   products-конфиг): `apps/**`, `packages/{api,native,cli,infrastructure,stylelint}/**`, `scripts/**`, `**/*.js`,
   `**/*.cjs`, `**/*.mjs`. Тесты — в области. Стандарт владельца: 6:04 / 4,53 ГБ (l1-after) — ПЕРЕВЫПОЛНЕН после
   A5: **`pnpm lint` (тёплый индекс, HEAD `b324640`): 5:32,62, пик 1 649 684 КБ (1,55 ГиБ), 2617 problems
   (turbo-фаза: utils 55, styles 4, components 59, sections 11, cu 227, uu 211, eu 212, fa 26; products-фаза
   5:09 / 1812)** — замер c4 (`.artifacts/lint/c4-lint.log`). Это новый стандарт: медленнее — баг.
   Корень старых 4,53 ГБ: `LINT_OVERVIEW=0` — непустая строка → правило перестраивало overview HTML на каждом
   debounce (исправлено в FA-SPEED).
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

### A1b. FA-THEME-2 — СДАН (в `47a6863`)
`themeProvider` — только монтирующий кусок/модульный оператор; barrel — один на файл; `theme.read` 0;
прогон `.artifacts/fa-theme2/overview.html`: 1597 находок, 2:43, пик 2,05 ГБ.

### A1c. FA-CONFIG-1 — СДАН (в `40bce81`)
Законы 11–13: `procedure` удалён, `pureFunction`/`handler` по закону 12, `no-hidden-store` (81: fa 45,
uu 16, cu 13, eu 7), kinds-only узлы, `--files <папка>`, `*.config.ts`, фасады → папки. 1597 → 1075;
«has no entity» 235 → 9, «not an entry» 242 → 0.

### A1d. FA-CONFIG-2 — СДАН (в `cbc5765`)
Сущности `class` (4) и `entry point` (1), barrel с `export default <identifier>` (38 → 40), разделение
`pipeline-unclassified.ts`. 1075 → **1070** (`.artifacts/fa-config2/overview.html`, 2:43, 2,18 ГБ);
structure 13 → 7: 4 молекулы в `atoms/*` (истинные → B1), 3 × `styles/helpers/*` (css только из
интерполяций → A2). vitest fa 81/716, tsc 0, eslint изменённых файлов 0.

### A4. Игнор + замер линта — СДЕЛАНО (`2f4b037`, `52f12a7`; числа в законе 8)
Замеры: c1 (`40bce81`/`cbc5765`) — регрессия: `lint:products` передавал `apps` → ESLint «all files ignored» →
35 с, rc 2; c2 — `apps` убран: 4:18 / 2,45 ГБ / 977 (но `**/tests/**` был исключён FA-CONFIG-1 и 4 пакета
падали из-за гонки `dist/ignore.js`); c3 — тесты возвращены, гонка устранена (`turbo.json` `lint.dependsOn`
`@md-code/follow-architecture#build`): 7:18 / 2,55 ГБ / 1809. Остаток: products-фаза медленнее стандарта → A5.
Хвост: `apps/_template-keystone` `ci:check:code` вызывает `pnpm lint` (apps вне области — вопрос владельцу);
корневой `node_modules/.bin/eslint` — битый симлинк (`pnpm install`).

### A2. FA-FRAMEWORK — СДАН (в `46c7e2f`)
`framework.css.*` (переезд из `css.*`; css-шаблоны только из интерполяций — `styles/helpers/*` — читаются),
`framework.tailwind.*`, `framework.test.*` (ридер `frameworks/test/index.ts`, `attach()` в `frameworks/facet.ts`);
1070 → 1073 (+6 истинных `proper-documentation` на невидимых раньше style-блоках), пик 2,18 ГБ (−14 %);
`pipeline-unclassified.kinds.ts` → `piece-forms.ts`. vitest 83/736.

### A3. DOC — СДАН (в `3b43bc1`)
README FA переписан по коду: порядок разделов, без повторов (`css.*`, `procedure`, `themeMount` убраны),
31 таблица, 22 примера; `tests/readme.test.ts` 43/43.

### A5. FA-SPEED — СДАН (в `b324640`)
Профиль: 13,5 % CPU products-фазы уходило на перестройку overview HTML (`LINT_OVERVIEW=0` — непустая строка);
кэш архитектуры (`config-state.ts` `cachedArch`) и хеша конфига (`fa-open.ts` `configHashOf`) на прогон.
Products 5:44 → 5:09, CLI 2:43 → 2:09 (1,99 ГБ), паритет находок (1070 + 1 необъяснённый `no-large-folders`
на `uu/tests` 40 файлов — проверить в B4). Замер c4 — стандарт в законе 8.

### A6. Приёмка — владелец (ЖДЁМ)
Свежий HTML `reports/architecture/overview.html` (13:14, 1070: rule 1032 / entity 34 / structure 4), таблицы в отчёте.
Проверять в браузере: Overview, Nodes, Entities → Graph View (data record, theme, barrel, atom, testCode),
Rules, Findings. После «ок»: этап B.

### A7. FA-GRAPH — СДАН (в `cd48509`)
Жалоба владельца (m07514): Graph View «0 nodes · 0 edges» — граф рисовал только объявленные разрешения
(у форм `where: root` = 0 рёбер), без бокса сущности и без того, что код делает. Сделано: `report/observed.ts`
(одна Map на файл, без `let`) собирает каждое оценённое ребро (`recordJudged` в `relations-edge.ts` до
фильтра отказов), `access.observed` — агрегат `(kind, from, to)` с `count`/`broken`/`sample`, слияние с
объявленными в `graph-entities.ts` (объявлено-не-наблюдено → пунктир; наблюдено-отказано → красное с числом);
бокс сущности всегда; пустой граф объясняет почему. Раскладка ConnectionsGraph: числа на рёбрах
(`kind ×N`, `✕ kind ×N`, без `×0`), подсказки `column` (выбранная = 1, кто использует = 0, что использует = 2),
естественная высота бокса в общих строках, `board/open-view.ts`: старт левый-верхний угол,
`min(100 %, fit по ширине)` (≥ 50 %, иначе 100 % + скролл), пан всегда; `start: "natural" | "fit"` на сцену —
Nodes остаётся fit. Числа: observed 1215 пар / 523 тыс. мест / 8529 отказов; data 26·187, theme 25·112,
barrel 27·135; находки 1070 = паритет; A/B CLI (`.artifacts/orch/fa/ab-time.log`): HEAD 2:40 / 2,11 ГБ против
рабочего дерева 2:38 / 2,12 ГБ; `pnpm lint` 5:44 / 1,54 ГБ / 1811 (стандарт 5:32 / 1,55 ГБ). Тесты:
`never-empty` (5), `observed-pairs` (8), `screen-render` (4) — на HEAD красные; `explicit-columns` (6);
fa 86/755, sections 41/359. Урок (m07563): на каждый класс бага — регрессионный тест, красный на HEAD;
сдавать только после собственных скриншотов.
Известный хвост: экран Nodes (`#/tree`) — карта 21 657 × 8325, «fit» даёт 3 % (полоска), при 100 % — срез
без коробок: нужна переделка раскладки дерева (коробки, читаемый масштаб, скролл) — отдельный шаг в B2;
у хабов (data record ~105 исходящих, testCode ~150) пилюли между колонками — плотная стена, читается по hover.

## 3. Этап B — правки по списку FA (порциями, каждая — коммит)
0. B0 — СДЕЛАНО (зелёное, см. §0). Урок: тесты пакетов — `turbo run test … --concurrency=1`, один корневой
   turbo в момент времени (иначе scope убивается по памяти). Корневой `pnpm build` перепроверить чисто (без агентов).
1. `packages/components`: 24 молекулы в `atoms/*` → `molecules/*` (entity-находки; 4 из них — `Caption`,
   `Empty`, `Row`, `Validation` уже с «belongs in»); атомы вне дома (8: `molecules/Table` grid, `shared/modals`,
   `textures`); дубли `shared/report-ui`, `Containers`; `Button` тянет `Loading` (25,6 КБ); CSS-долг;
   тест-стенд; `ThemeProvider` в 7 файлах components/sections (закон 4, `no-theme-mount-in-a-component`).
2. `packages/sections`: отчёт (`PairBrowser` — REPORT-2d), `CodeDiff`, `ConnectionsGraph`, `FolderStructure`;
   `styles.ts`-подчасти; `ThemeProvider` в секциях → потребитель; экран Nodes отчёта FA — переделка раскладки
   карты (21 657 × 8325: fit 3 % — полоска) под закон «скролл, а не ужатие» (A7).
3. `packages/styles`: STYLES-2 по `.artifacts/styles2/DESIGN.md` — зоны → потребители, один `zIndex`,
   системный шрифт, тесты с нуля; зоновые темы (`themes/board.ts`, `editor.ts`, `zones/*` — entity-находки) → потребители.
4. Продукты uu/eu/cu/fa: `let` уровня модуля → `const`/замыкание (закон 11, `no-hidden-store` 81),
   `require` в e2e-тестах → импорт исходника (`no-require` 101), `no-name-repeats-its-neighbours` 383
   (решение владельца — оставить), eslint-долг в ноль (utils 55, cu 226, eu 212, uu 211, fa 25, components 59),
   пересылки-фасады, отчёт fa на общих компонентах, литералы.
5. README ↔ код по всем пакетам (DOC-2).

## 4. Этап C — после чистой архитектуры
`@md/lint` (eslint + stylelint; удалить `packages/eslint`, `packages/stylelint`; `PUBLISHING.md` — файл
владельца, просить разрешение) → разбиение на репозитории (`md-utils`, `md-components`, `md-sections`,
`md-styled`, `md-tsconfig`, `md-lint`, четыре инструмента) → публикация по команде «публикуй» → подключение
опубликованных версий → удаление переносов из `md-starter` самым последним. Перед публикацией: `pnpm install`
(lockfile устарел), clean untracked.

## 5. Что нужно от владельца сейчас
1. Приёмка A6: свежий HTML (13:14) + живой мост `http://127.0.0.1:4317/` (открыть во встроенном браузере).
2. `ci:check:code` в `apps/_template-keystone` вызывает удалённый `pnpm lint` — убрать/заменить на `tsc --noEmit`?
3. `fa-report/.../components/GraphView.tsx` монтирует тему внутри отчёта FA (8 `no-theme-mount`) — правка в B4?
4. `no-large-folders` на `uu/tests` (40 файлов) — принять как долг B4 или поднять порог?

## 6. Фоновые мелочи (не блокируют)
INDEX-8 (чистка секций индекса), fa в `products.js`, осиротевший `next` pid 2078216, мост телефона не
выключать, ≤ 3 агентов одновременно, без `/tmp`, ничего вне `md-starter`.
