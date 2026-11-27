# CONTINUE PROMPT — как продолжить работу в текущей ветке (для Pedant/.pi)

> Вставь этот блок как первый промпт новой сессии в Pedant. Он самодостаточен:
> Pedant не имеет контекста прошлой сессии, поэтому всё нужное здесь.

---

Ты продолжаешь работу над монорепо `/home/legion/Documents/fun/md-starter`, ветка `refactor/design-system` (HEAD = `c808efd`).

> ВАЖНО про рабочую папку: workspace root может быть открыт как `/home/legion/Documents/fun`
> (это просто контейнер с несколькими отдельными git-репозиториями). НАШ git-репозиторий и весь код —
> в подпапке `/home/legion/Documents/fun/md-starter`. Все git-команды (`git log/status/add/commit/diff`)
> и все сборки выполняй ИЗ `/home/legion/Documents/fun/md-starter` (`cd` туда перед каждой командой).
> Все пути в этом файле и в HANDOVER.md — абсолютные, поэтому не зависят от текущей папки.

Сначала прочитай файлы `/home/legion/Documents/fun/md-starter/HANDOVER.md` (карта проекта),
`/home/legion/Documents/fun/md-starter/PLAN-X.md` (полный план) и
`/home/legion/Documents/fun/md-starter/VISUAL-ACCEPTANCE-CRITERIA.md` (законы приёмки).
Затем продолжай по плану ниже.

## Жёсткие правила

1. Работаем ТОЛЬКО в `md-starter/packages`. `/home/legion/Documents/fun/*` — устаревшие оригиналы, не трогаем.
2. `pnpm` сломан — все команды через `node` напрямую (см. HANDOVER §2).
3. Агенты: ТОЛЬКО `coder-agent` с `model="DeepSeek V4.1 Flash (deepseek)"`, максимум 2 параллельно, без git-записей. Коммиты делаю я лично.
4. Каждого агента проверяю лично по трём осям: (A) работает ли UI в браузере, (B) насколько GENERIC (нет доменных слов property/value/entity, нет веток по вкладкам/колонкам), (C) правильное место (утилита→`@md-code/utils`, компонент→`components`, секция→`sections`, общая логика→`report-shared`).
5. Коммит — по фазе, после личной верификации. Только PATCH-бампы. Публикация — только по явной команде «публикуй».
6. Законы отображения — в `memory/repo/visual-acceptance-criteria.md` (пункты 3f/3g/3h): column law (неЮ100%-слияние строк в любой колонке), wall law (unit ≠ block; разрыв ≥ 2 непокрытых строк; разные % = разные ключи; абсолютный центр плато), one-alpha law (полупрозрачные заливки не складываются), hover source (строка→1 unit+полоса; тело блока→весь блок, без подсветки слов).

## Текущий статус (сделано)

См. HANDOVER §3. Ключевое: группировка лент (закон стен), одна альфа (наложение не усиливает цвет),
hover-каналы (строка/слово vs тело блока) — всё сделано и проверено в браузере.
Тесты зелёные: sections 314, utils 46, uu 250, eu 259, cu 92, FA 536.

## Что делать дальше (по порядку)

1. **W2a**: `packages/utils-uniqueness/report/user-report/data/collect.ts` (~1223 строк) — вынести generic-части в shared utils, конкретные сигнатуры — в `data/lanes/*.ts`.
2. **W2b**: `packages/utils-uniqueness/report/user-report/src/components/pair/PairDiff.tsx` (~740 строк) — разбить на atoms/molecules в `@md-code/components`.
3. **W2c**: `packages/sections/default/data-display/CodeDiff/ribbon/{model,measure,position}.ts` (458/388/267 строк) — разбить на модули; `pctLabel`/`SORTS` → shared.
4. **W3a**: FA — граф для where-less сущностей (node-typed where через `rolesAtNode`); убрать текстовое полотно над графом.
5. **W3b**: FA EntityDetail + «Detected by» → GRID (не flex/absolute); читаемые captions.
6. **W3c**: KIND-чипы — убрать duplicate/similar (severity-бейдж остаётся).
7. **Полный self-scan** uu/eu/cu/FA по всем пакетам + разрешить конфликты переносом.
8. **README** для uu/eu/cu/FA.
9. **Финальный подробный отчёт** владельцу.

На каждый пункт: сформулируй точное ТЗ агенту (с запретами «не трогать» и фикстурами-тестами ДО имплементации), дождись отчёта, проверь сам (tsc + vitest + браузер/пиксели), затем коммит фазы.

## Как проверять (кратко)

- Тесты: `cd packages/<pkg> && node node_modules/vitest/vitest.mjs run --no-file-parallelism`.
- Typecheck: `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`.
- После правки в `sections`: пересобрать sections dist → 3 бандла (`node scripts/build-report-bundle.mjs`) → overview (см. HANDOVER §2).
- Браузер: открыть `reports/<pkg>-overview-X.html`, после регенерации — hard reload. Головные пары и ожидания — в HANDOVER §6.
- MCP-браузер: hover через `dispatchEvent(pointerover)`, пиксели — растеризация SVG→canvas, скролл-follow — только юнит-тестами.

## Первый шаг

Начни с чтения `HANDOVER.md` и `PLAN-X.md`, затем подтверди, что видишь ветку `refactor/design-system`
с HEAD `c808efd` и чистое дерево (кроме scratch в `reports/`). После этого приступай к **W2a**.
