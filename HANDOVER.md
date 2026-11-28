# HANDOVER — состояние проекта (переезд VS Code Chat → Pedant/.pi)

> Дата: 2026-11-25. Автор: предыдущая сессия агента.
> Этот файл — карта. Готовый промпт для продолжения лежит в `CONTINUE-PROMPT.md`.

---

## 1. Где мы и на какой ветке

- **Рабочий репозиторий:** `/home/legion/Documents/fun/md-starter`
- **Ветка:** `refactor/design-system` (HEAD = `c808efd`)
- **НЕ трогать:** `/home/legion/Documents/fun/*` — originals, устаревшие, не редактируем и не тестируем.
- Монорепо (packages/): `api, cli, components, component-uniqueness, entities-uniqueness, eslint,
  follow-architecture, infrastructure, native, report-shared, sections, styles, stylelint, tsconfig,
  types, utils, utils-uniqueness`.

**4 продукта (eslint-правила + отчёты):**
| сокращение | пакет | что делает |
|---|---|---|
| uu | `utils-uniqueness` | дубликаты функций/утилит |
| eu | `entities-uniqueness` | дубликаты сущностей/типов (mst, классов, енумов) |
| cu | `component-uniqueness` | дубликаты React-компонентов |
| FA | `follow-architecture` | проверка архитектуры (entities/rules по `architecture.yaml`) |

**Общий UI:** `packages/sections` → компонент `CodeDiff` (доска: колонки кода + коридор с лентами). Один на все 4 отчёта.

---

## 2. Как собирать / тестировать (pnpm СЛОМАН — всегда через `node`)

```bash
cd /home/legion/Documents/fun/md-starter

# typecheck одного пакета
cd packages/sections && node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit

# build sections (dist)
node node_modules/vite/bin/vite.js build

# тесты одного пакета
node node_modules/vitest/vitest.mjs run --no-file-parallelism
```

**Полная цепочка после ЛЮБОЙ правки в `sections` (иначе браузер показывает старьё — каждая ступень устаревает независимо):**
```bash
cd /home/legion/Documents/fun/md-starter/packages/sections \
  && node node_modules/typescript/bin/tsc -p tsconfig.json \
  && node node_modules/vite/bin/vite.js build
# пересобрать 3 бандла отчётов (бандл эмбедит sections ИЗ ИСХОДНИКОВ):
for p in utils-uniqueness entities-uniqueness component-uniqueness; do \
  (cd /home/legion/Documents/fun/md-starter/packages/$p && node scripts/build-report-bundle.mjs); done
```
Бандл кладётся в `packages/<pkg>/dist/report/user-report/build/bundle.prebuilt.js` — runtime читает ЕГО первым.

**Перегенерация overview (HTML для браузера):**
```bash
# uu
cd /home/legion/Documents/fun/md-starter/packages/utils-uniqueness && node dist/main.js \
  --repo-root . --roots tests/duplicates --app-roots tests/NOT_duplicates \
  --overview /home/legion/Documents/fun/md-starter/reports/utils-overview-X.html
# eu
cd /home/legion/Documents/fun/md-starter/packages/entities-uniqueness && node dist/main.js \
  --repo-root . --roots tests \
  --overview /home/legion/Documents/fun/md-starter/reports/entities-overview-X.html
# cu
cd /home/legion/Documents/fun/md-starter/packages/component-uniqueness && node dist/main.js \
  --repo-root . --roots tests \
  --overview /home/legion/Documents/fun/md-starter/reports/components-overview-X.html
# FA (полный репо, ~258s; --overview нужен АБСОЛЮТНЫЙ путь)
cd /home/legion/Documents/fun/md-starter/packages/follow-architecture && node dist/bin/follow-architecture.js \
  --config ../../architecture.yaml \
  --overview /home/legion/Documents/fun/md-starter/reports/architecture-overview-X.html
```

**Тестовые базлайны (текущие, все зелёные):**
- sections: **314** (37 файлов)
- utils: **46**
- uu: **250**
- eu: **259**
- cu: **92**
- FA: **536** (из прошлой сессии; не перезапускался в этой)

---

## 3. Что уже сделано (коммиты этой ветки, от новых к старым)

| commit | что |
|---|---|
| `c808efd` | hover-каналы разделены: строка/слово → 1 unit + его полоса сквозь тело; тело/подпись блока → весь блок; hover на блок НЕ подсвечивает слова |
| `b52672c` | закон одной альфы: полупрозрачные заливки НЕ складываются; одна paint-группа на цвет; тело блока рисуется 1 раз; unit'ы = рукава |
| `e5ab1ff` | закон стен (grouping): unit ≠ block; стена по смежным строкам; блок = один ключ в стене; одно плато + одна подпись; бюджет подписей |
| `775b233` | единый скролл (ленты перерисовываются синхронно в экранных координатах; банда не растёт) + generic fact-ленты + similarity в utils |
| `07889be` | FA X-G2: перфо-кэши (целый репо >600s → 258s) |
| `4aa0240` | X-M: вынос graph/code-preview/ui/filter в components+sections+report-shared |
| `c434a87` | X-G: перфо eu O(n³)→O(n²), FA lazy refs |
| более ранние | X-L (role→entity, invariant→rule + architecture.yaml новый формат), X-E self-import/symbol, X-I values, X-J ignored-sync, X-K severity, X-C/D пагинация+фильтры, X-A column law, X-H evidence gates |

**Ключевые законы (полностью — в `memory/repo/visual-acceptance-criteria.md`, пункты 3f/3g/3h; ниже кратко):**
1. **Column law (3f):** в ЛЮБОЙ колонке смежные строки с 100%-идентичным нормализованным текстом сливаются в одну (99% — разные). Это в `sections/.../columns/merge.ts`.
2. **Wall law (3g):** `unit` = один факт (id/ends/hover — не трогаем); `block` = сахар (unit'ы одной стены с одинаковым ключом = одно плато + одна подпись). Стена = непрерывный участок строк, разрыв ≥ `RIBBON.WallGapRows` (=2) непокрытых строк. Разные % = разные ключи. Абсолютный центр плато (`MeasureArgs.plateau`), а не per-unit shift (иначе «вентилятор»).
3. **One-alpha law (3h):** все фигуры одного цвета в коридоре — в ОДНОЙ `<g data-paint="color@alpha" opacity>`, заливка без альфы (`splitAlpha` в `ribbon/hooks/tone.ts`); тело блока — 1 `<path data-block-plateau>`, unit'ы — только `sleeves`. Пиксельная проверка: 1 красный слой над фоном = `rgb(63,42,49)`, 2 слоя = `rgb(94,52,58)`.
4. **Hover source:** 3 канала — строка/слово (`[data-item]`, слово `[data-anchor]`) → только этот unit: его рукава, его слова, его твин И его собственная доля тела блока (горячий unit ОТДЕЛЯЕТСЯ от стоящего блока и забирает плато с собой — `paintedBlocks`, у стоящего остаётся `plateau: null`; отдельной тонкой полосы `[data-unit-lane]` больше нет, это был стаб); тело блока (`[data-ribbon-members]`) или подпись (`[data-caption]`) → весь блок, без подсветки слов (`highlightsChain = null`); рукав unit'а (`[data-ribbon]`) → только этот unit. Блок горит только от `hotBlock`, никогда от `hotRibbon`.
5. **Pairing (axis 1) = только текст-идентичность; gluing (axis 2) = только caption-идентичность.** Позиционное k↔k запрещено.
6. **Severity:** duplicate→error(red), similar→warn(yellow); extract/part→error; weak/missing/trash→warn.
7. **FA:** `role`→`entity`, `invariant`→`rule` (везде, включая `architecture.yaml`).

---

## 4. Что осталось (порядок)

1. **W2a** — `uu/report/user-report/data/collect.ts` (~1223 строк) → вынести generic-части в shared utils; конкретные сигнатуры — в `data/lanes/*.ts`. Приёмка: generic-греп, suites, браузер.
2. **W2b** — `uu/.../components/pair/PairDiff.tsx` (~740 строк) → atoms/molecules в `@md-code/components`.
3. **W2c** — `sections/.../ribbon/{model,measure,position}.ts` (458/388/267 строк) разбить; `pctLabel`/`SORTS` → shared.
4. **W3a** — FA: граф для where-less сущностей (node-typed where через `rolesAtNode`); убрать текстовое полотно над графом.
5. **W3b** — FA EntityDetail + «Detected by» на GRID (не flex/absolute); читаемые captions (синяя коробка packages/api).
6. **W3c** — KIND-чипы: убрать duplicate/similar (severity-бейдж остаётся).
7. **Полный self-scan** uu/eu/cu/FA по всем пакетам + разрешить конфликты переносом (styles README — библия).
8. **README** uu/eu/cu/FA.
9. **Финальный подробный отчёт** владельцу.

---

## 5. Протокол работы (обязателен)

- **Агенты:** только `coder-agent` с `model="DeepSeek V4.1 Flash (deepseek)"`, максимум **2 параллельно**, **без git-записей** (git — лично я). Каждого агента проверяю лично: A) работает ли UI в браузере, B) насколько GENERIC (без доменных слов property/value/entity, без веток по вкладкам/колонкам), C) куда положил (утилита→`@md-code/utils`, компонент→`components`, секция→`sections`, общая логика отчётов→`report-shared`).
- Коммит — **по фазе**, после личной верификации (tsc + vitest + браузер/пиксели). Только **PATCH**-бампы версий. `publish` — только по явной команде «публикуй» (нужен OTP).
- Вернуть агенту не-generic работу с инструкцией — не чинить самому хотфиксами.

## 6. Проверка в браузере (важно)

- file:// страницы кэшируются → после регенерации **hard reload** (или открыть заново `forceNew`).
- Страницы: uu `reports/utils-overview-X.html`, eu `reports/entities-overview-X.html`,
  cu `reports/components-overview-X.html`, FA `reports/architecture-overview-X.html`.
- **Головные пары для проверки:**
  - eu mst: `#/pair?id=duplicate:tests/duplicates/mst/document-type.ts#DocumentData=>tests/duplicates/mst/document-type.ts#DocumentStoreModel` → должно быть **3 блока** (property / property type / зелёный property).
  - eu cart: `e03` CartState↔CartStore → **2 блока**.
  - eu releaseGate Values: `e07` → **2 блока `value`** (легитимный разрыв `],`+пустая строка).
  - eu metadata Values: `extract:.../generic/page-a.tsx#metadata=>.../page-b.tsx#metadata` → **1 блок `value`**.
  - uu clamp↔bound: `#/pair?id=duplicate:tests/NOT_duplicates/format.ts#clamp=>tests/duplicates/numberDups.ts#bound` → **5 блоков, все с подписью**.
- **MCP-браузер не умеет:** native scroll-события от программного `scrollTop` (rAF мёртв), viewport 0×0 когда вкладка скрыта, hover мышью по скрытой странице. Поэтому: hover — через `el.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,...}))`; пиксели — растеризация SVG→canvas (`isPointInFill` НЕ достаточен для альфы — сравнивай RGB); скролл-follow проверяется юнит-тестами (`tests/view/scroll-follow.test.tsx`), не браузером.

## 7. Прочие подводные камни

- Сначала читать `memory/repo/visual-acceptance-criteria.md` — там ВСЕ законы приёмки.
- Бандл эмбедит sections из ИСХОДНИКОВ (alias `@md-code/*` = symlink на workspace packages) — не из `sections/dist`.
- FA полный self-scan падает по OOM (4GB) → использовать минимальный flat-config eslint (`/tmp/fa-eslint-min.mjs` с `tseslint` parser + `project: tsconfig.json`).
- Версии: utils локально `0.0.2` (на npm 0.0.1). Публиковать только по команде.
