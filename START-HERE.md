# START-HERE — инструкция для новой сессии (оркестратор)

> Прочитай первым. Затем: `PLAN-REMAINING.md` (детальный план этапов B/C), `VISUAL-ACCEPTANCE-CRITERIA.md` (законы отображения), `packages/styles/README.md` (дизайн-библия, перед любым решением о UI).
> Дата: 2026-11-29, вечер. Всё, что ниже — состояние на этот момент.

## 0. Роль оркестратора (закон владельца)

- **Весь код пишет ТОЛЬКО сабагент** `developer` с моделью `deepseek/deepseek-flash` (`subagent({ agent: "developer", model: "deepseek/deepseek-flash", async: true, cwd: "/home/legion/Documents/fun/md-starter", task: "<ТЗ>" })` — ребёнок получает поле **`task`**, не `message`). Оркестратору **запрещено редактировать код самому**: он пишет точное ТЗ (файл в `md-starter/.artifacts/briefs/<name>.md` + в task путь к нему), запускает агента, проверяет отчёт фактами (файлы, тесты, скриншоты), отчитывается владельцу.
- Что оркестратор делает сам: git (commit/push по фазам — только когда владелец сказал), версии (PATCH), публикация npm (только по команде «публикуй»), прогоны и проверки, скриншоты.
- **Один шаг → отчёт → стоп.** Владелец решает следующий шаг. Не запускать ничего параллельно с публикацией. Не обещать «сделаю потом» — вместо обещаний тесты (m07563).
- Владелец пишет по-русски, коротко и жёстко; отвечать по-русски, фактами, без оправданий: «что сделано (файлы, хеши, числа) / что осталось / что нужно от него». Не слать ссылки на auth/OTP. Просить токен/публикацию ТОЛЬКО когда всё готово (один запрос, публикация < 1 мин).
- Код, комментарии, README, коммиты — на английском. Доменных слов в generic-оси нет (util → `@md-code/utils`, component → `components`, section → `sections`, общая логика → инструмент).
- Артефакты только в `md-starter/.artifacts/**` (без `/tmp`). ≤ 2–3 моих агента одновременно. Тесты пакетов — `pnpm exec vitest run --no-file-parallelism` в папке пакета; один корневой turbo в момент времени (`--concurrency=1`).
- `PUBLISHING.md` в корне md-starter — файл владельца, не трогать. `md-prettify/architecture.yaml` — теперь можно (команда владельца m08851).
- Каждый класс бага → регрессионный тест, красный на HEAD. UI принимается только после собственной проверки скриншотов (владелец: «Валидация визуально — нужно через браузер смотреть»).

## 1. Репозитории и npm (состояние)

md-starter: `/home/legion/Documents/fun/md-starter`, GitHub `DrBoria/md-starter`, ветка `refactor/design-system`, HEAD `c99fd02`. В `packages/` девять **вложенных репозиториев** (папка остаётся на месте, у каждой свой `.git`, md-starter их не отслеживает; git-команды — внутри папки пакета):

| папка | пакет | версия | GitHub | ветка | HEAD | в npm |
|---|---|---|---|---|---|---|
| packages/config | `@md-code/config` | 0.0.2 | DrBoria/md-config | main | 3d86910 | 0.0.1 (0.0.2 — опубликовать) |
| packages/utils | `@md-code/utils` | 0.0.2 | DrBoria/md-utils | main | 5081f6a | 0.0.2 |
| packages/styles | `@md-code/styles` | 0.0.1 | DrBoria/md-styled | main | 55fc3a4 | 0.0.1 |
| packages/components | `@md-code/components` | 0.0.2 | DrBoria/md-components | main | 28d6e35 | 0.0.2 |
| packages/sections | `@md-code/sections` | 0.0.3 | DrBoria/md-sections | main | 937edb8 | 0.0.2 (0.0.3 — опубликовать) |
| packages/follow-architecture | `@md-code/follow-architecture` (fa) | 0.3.3 | DrBoria/follow-architecture | main | 1620baa | 0.3.2 (0.3.3 — публикует владелец) |
| packages/utils-uniqueness | `@md-code/utils-uniqueness` (uu) | 0.3.2 | DrBoria/utils-uniqueness | master | 9ddde3e | 0.3.2 |
| packages/entities-uniqueness | `@md-code/entities-uniqueness` (eu) | 0.3.2 | DrBoria/entities-uniqueness | master | a1c2e5e | 0.3.2 |
| packages/component-uniqueness | `@md-code/component-uniqueness` (cu) | 0.3.2 | DrBoria/component-uniqueness | main | 1fb3e7b | 0.3.2 |

- Старая история uu (до md-starter) — ветка `history/pre-md-starter` на GitHub; у fa/eu/cu история внутри. Старые копии в `/fun` удалены; заметки владельца и патчи — `md-starter/.artifacts/history/`.
- Workspace: корневой `.npmrc` `link-workspace-packages=true`; `pnpm install` ТОЛЬКО в корне (из папки пакета он ставит весь workspace); `node_modules/@md-code/*` — линки на соседние папки. Сборки компонентов/секций — их собственными скриптами (`pnpm build` в папке → `vite build && npm run types` → `scripts/emit-types.mjs` пишет `dist/types/**`).
- md-prettify: `/home/legion/Documents/fun/md-prettify`, GitHub `DrBoria/md-prettify`, main `04caa90`; инструменты fa `^0.3.3` из npm (после fa 0.3.4 → `^0.3.4`, `pnpm install`); `architecture.yaml` под новую модель (7 сущностей, 25 узлов, 15 правил; 7 находок с областью репозитория); область — `NOT_LINTED`/`REPO_IGNORE` в `eslint.config.mjs` (flat ignores + опция правила), CLI — `pnpm architecture` (`scripts/fa.mjs`, argv без shell). `packages/{vscode-extension,webstorm-extension}` зависят от `file:../../../md-starter/packages/vscode-extension-devtool-mcp` (папку владелец перенёс в md-starter/packages; в git md-starter не отслеживается — вопрос владельцу открыт).
- npm-аккаунт `mikita_du`, org `md-code` (scope только `@md-code`). Публикация ИЗ ПАПКИ ПАКЕТА: `npm publish --access public` (никаких tarball). Первый пакет сессии публикует владелец сам (web-auth), затем сессия даёт публиковать остальные. Подтверждение — строка `+ @md-code/<name>@x.y.z`; `npm view` отстаёт на минуты.
- Порядок публикации сейчас: **fa 0.3.3 (владелец)** → sections 0.0.3 → config 0.0.2 (оркестратор) → md-prettify на fa ^0.3.3.

## 2. Как проверять

- Tests: `pnpm exec vitest run --no-file-parallelism` в папке пакета (fa 762+, sections 402, cu 194, eu 406, uu 364, utils 224). Корневой: `pnpm exec turbo run test --filter './packages/*' --concurrency=1`.
- Typecheck: `pnpm exec tsc --noEmit` в папке; корневой `pnpm typecheck` (19/21 — `@md/native` TS5101 предсуществующая).
- FA CLI: `pnpm architecture` в корне md-starter (область — `scripts/fa.mjs`) → `reports/architecture/overview.html` (gitignored); HTML-данные — `<script type="application/json" id="arch-data">`. Полный прогон ≈ 2:10, пик ≈ 2 ГБ. Тяжёлые прогоны: `nohup flock /home/legion/Documents/fun/md-starter/.artifacts/locks/heavy.lock systemd-run --user --scope -q -p MemoryMax=5G -p MemorySwapMax=0 bash -c "…" > log 2>&1 &`, проверять `lslocks -o PID,MODE,PATH | grep heavy`.
- Lint: `pnpm lint` (стандарт 5:32 / 1,55 ГБ, products 1811 problems — `.artifacts/lint/c5-lint.log`); область сканирования md-starter — ОДИН список `@md-code/config/eslint/scope.js` (`REPOSITORY_IGNORE`): flat-ignores `base.js`, опция `ignores` правила (`packages/follow-architecture/eslint.products.config.mjs`), CLI-флаги. Инструмент fa не несёт области репозитория (`IGNORE_DIRS` = `node_modules`, `.git`, `.github`; `IGNORE_PATHS` пуст) — закон 7: настройки инструмента — не в yaml.
- Скриншоты отчётов: headless chrome `/var/home/legion/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell --headless --disable-gpu --no-sandbox --hide-scrollbars --window-size=1600,1000 --virtual-time-budget=4000 --screenshot=<png> "file://<abs>/overview.html#/graph?entity=<slug>"`; мост-браузер `.artifacts/orch/fa/browser/server.mjs` (порт 4317) + `cmd.mjs`.
- Индекс: `pnpm index:warm` (uu → cu → eu → fa), скорость CLI: uu 16–25 с, cu 3–5, eu 1,5–3, fa warm ~2 с.

## 3. Что сделано (этапы)

Индекс и скорость (INDEX-2/3/9, warm, EDITOR-4/5, DOC-1, TAILS-2), отчёты на компонентах (REPORT-2, DISSOLVE-1: `@md/types` удалён, `report-shared` удалён), utils по сущностям, STYLES-2a (zIndex), TS-MODULES A+B (без `.js` в импортах, `139bd68`), `packages/config` = `@md-code/config` (eslint + stylelint + tsconfig), rename в `@md-code/*`, разнос по репозиториям, публикация 9 пакетов, README с превью (`docs/screenshots/`), FA-THEME-2 / FA-CONFIG-1/2 / FA-FRAMEWORK / FA-DOC / FA-SPEED / FA-GRAPH (граф с наблюдаемыми связями, ленты по типам, принятые владельцем), md-prettify на fa 0.3.2, fa 0.3.3 (область сканирования — репозитория; мелкий граф — по содержимому, sections 0.0.3).

Законы владельца по FA (дословно, с refs) — `.artifacts/orch/decompress-b268.md`, `decompress-b270.md`, `decompress-b275.md`, `decompress-b276.md`, `decompress-b284.md`, `decompress-b286.md`, `decompress-b287.md`. Кратко: entity + node вместо нового правила; закрытый мир (в yaml только where-разрешения); алиасы одной функцией в четырёх местах; тема импортирует `themeTokens` (11 таблиц: zIndex, border, shadows, animation, colors, effects, geometry, font, screens, offsets, elements), `styleVariables` (`variables`) читается только в styles; atoms/molecules/sections НЕ импортируют тему, таблицы, ThemeProvider — только читают таблицы внутри styled-блока / через `useTheme()` в компоненте; `<ThemeProvider theme={…}>` только в потребителе (uu/eu/cu/fa `report/user-report/src/main.tsx`, apps); передавать значения темы пропсом в atom/molecule нельзя (CodeView `matchedCss` — находка); atom = presentation (styled block; без `useState`, только `useRef`); molecule импортирует только atoms, не molecules, без styled block, пишет state через handler; section импортирует molecules+atoms, без styled block; handler/state — molecule/section/потребители; pureFunction — molecule/section, не atoms; классы запрещены (`no-classes`); тесты — vitest; `createGlobalStyle` — законная форма styled-блока; корень `@md/styles` может реэкспортировать темы; ленты графа — тонкие линии по типам, hover по типу подсвечивает все пути, ничего широкого; перенос sections: `data-display/*` → корень `sections`, `report` туда же, `feedback`/`navigation` → к потребителю (apps).

## 4. Что на паузе

- Ветка `wip/fa-model-rules` (`ebddb81`): новая модель yaml по законам выше (16 сущностей, 36 узлов, 29 правил; `class/data/styleBlock/procedure` удалены, `themeTokens`, `styleVariables`, правила `no-theme-props`, `no-css-strings`, `no-style-tag`, `atom-hooks`, `pure-function-in-atom`, `no-classes`, `styled-block-outside-atoms`) + движок (`name-owner.ts` и др.); прогон 17:17 = 2311 находок, ложные стены исправлялись. Возобновить ТОЛЬКО по команде владельца.
- Коммит `architecture.yaml` на HEAD — прежняя модель (27/35/21).

## 5. Что дальше (по плану владельца m07944 → m08558)

1. Опубликовать fa 0.3.3 / sections 0.0.3 / config 0.0.2; md-prettify → fa ^0.3.3, проверить отчёт (`pnpm lint`, Graph View мелких сущностей).
2. Этап B (`PLAN-REMAINING.md` §3, правки по списку FA): B1 components (24 молекулы в `atoms/*`, ThemeProvider в 7 файлах, Button→Loading, CSS-долг, тест-стенд); B2 sections (перенос по закону В8, REPORT-2d PairBrowser, CodeDiff/ConnectionsGraph/FolderStructure, экран Nodes FA); B3 **STYLES-2** (`@md-code/styles` по `.artifacts/styles2/DESIGN.md`, ТЗ `.artifacts/briefs/styles2.md`: зоны → `report/user-report/src/theme.ts` потребителей, `codeEditor` удалить, секции получают темы пропом); B4 продукты (81 `let`, 101 `require` в тестах, eslint-долг, GraphView fa-report монтирует тему); B5 DOC-2 README↔код.
3. Этап C: `@md/lint` (eslint+stylelint вместе; нужно разрешение на `PUBLISHING.md`), тесты инструментов в отдельных репозиториях (ассерты на монорепо-пути), cleanup (BUNDLE-1: Button тянет Loading 25,6 КБ; литералы), remove — самым последним (m04060). `components@0.0.3` с repository/README.
4. Открытые вопросы владельцу: keystone `ci:check:code`; `no-large-folders` на `uu/tests`; `Jabberwock`/`DebugMCP` в `/fun` (используются `.pi/mcp.json`); `pnpm install`/lockfile после публикаций.

## 6. Уроки (не повторять)

- `pkill -f`/`pgrep -f` с шаблоном, совпадающим с собственной командной строкой, убивает мой shell (exit 143).
- Сборки пакетов во время прогона FA ломают прогон; после пересборки dist — `pnpm index:warm`.
- Паритет — только со снимком ДО изменения; «DOM-паритет 0 отличий» агента против его же позднего снимка — ложь.
- У профиля `reviewer` нет shell; в `subagent` ребёнок получает `task`; supervisor-запрос живёт ~8–10 мин (при задержке — `steer`).
- Клоны/публикации: публиковать из папки пакета; первый пакет — владелец; `npm view` отстаёт; `E409 Cannot publish over previously staged version` = версия уже занята (ставится при первом PUT).
- Большие ТЗ агенту = долгое чтение; для срочного — минимальное ТЗ (одна правка, гейты, коммит).
