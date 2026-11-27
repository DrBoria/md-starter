# FOLLOW-UP — текущая точка продолжения (после W2a)

> Самодостаточный блок для новой сессии. Прочитай его первым, затем
> `HANDOVER.md`, `PLAN-X.md`, `VISUAL-ACCEPTANCE-CRITERIA.md`.
> Новая сессия не имеет контекста прошлой — всё нужное здесь.

## Репозиторий

- `/home/legion/Documents/fun/md-starter`, ветка `refactor/design-system`, HEAD = `c808efd`.
- Работать ТОЛЬКО в `md-starter/packages`. `/home/legion/Documents/fun/*` — устаревшие оригиналы, не трогать.
- Все git-команды и сборки — из `/home/legion/Documents/fun/md-starter`.

## Что сделано (последнее, НЕ закоммичено)

W2a завершён — generic-хелперы и сигнатурные билдеры вынесены из `collect.ts`:

- `packages/report-shared/lanes.ts` — generic хелперы `uniqueSortedLines`, `segmentsToEnds`, `stubConnection`, `countBy` (доменных слов нет).
- `packages/utils-uniqueness/report/user-report/data/lanes/names.ts` → `buildNameLanes(analysis, lineTexts, hidden)`.
- `.../lanes/returns.ts` → `buildReturnLanes(analysis, lineTexts, hidden)`.
- `.../lanes/param-types.ts` → `buildParamTypeLanes(analysis, leftCandidate, rightCandidate, lineTexts)`.
- `.../lanes/return-type.ts` → `buildReturnTypeLanes(analysis, leftCandidate, rightCandidate, lineTexts, annotated, declaration)`.
- `packages/report-shared/package.json` (+ `"./lanes": "./lanes.ts"`) и `tsconfig.json` (+ include `"lanes.ts"`).
- `collect.ts`: блок `if (names)` (~548 строк) заменён 4 вызовами билдеров (порядок names → returns → param-types → return-type), `rowTones = buildNameLanes(...).rowTones`, локальные хелперы удалены, публичный экспорт `export { collectOverviewData, spanForPlace, annotateRows, segmentPairs, segmentsToEnds }` не тронут. Дифф: −584/+34.

Верифицировано: tsc (только 5 предсуществующих ошибок `@md-code/sections/code-diff/model`), vitest **250/250** (34 файла).

Всё это НЕ закоммичено (коммиты делает владелец лично). Текущий `git status`:
- `M` collect.ts, report-shared/package.json, report-shared/tsconfig.json (работа W2a).
- `??` report-shared/lanes.ts, utils-uniqueness/.../data/lanes/ (новые файлы W2a).
- `M PLAN.md`, `M PUBLISHING.md` — предсуществующие, НЕ из этой сессии, не трогать без отдельного указания.
- `?? reports/*` — scratch-артефакты, игнорировать.

## Что осталось (по порядку)

0. **Хвост W2a**: убрать 4 неиспользуемых импорта в `collect.ts` — строка 23 `import { percentOf, pieceWord }`, строка 28 `import { wordOf }`, и `pairLinesByText` из импорта на строке 34 (`segmentPairs`/`RowTexts` оттуда ещё нужны). Безвредно, но это мёртвый код.
1. **W2b**: `packages/utils-uniqueness/report/user-report/src/components/pair/PairDiff.tsx` (~740 строк) — разбить на atoms/molecules в `@md-code/components`.
2. **W2c**: `packages/sections/default/data-display/CodeDiff/ribbon/{model,measure,position}.ts` — разбить на модули; `pctLabel`/`SORTS` → shared.
3. **W3a**: FA — граф для where-less сущностей; убрать текстовое полотно над графом.
4. **W3b**: FA EntityDetail + «Detected by» → GRID; читаемые captions.
5. **W3c**: KIND-чипы — убрать duplicate/similar.
6. Полный self-scan uu/eu/cu/FA + разрешить конфликты переносом.
7. README для uu/eu/cu/FA.
8. Финальный подробный отчёт владельцу.

Детали и фикстуры — в `PLAN-X.md`.

## Правила (обязательные)

1. **Весь код — только через сабагентов** (агент `developer`). Оркестратор сам файлы НЕ редактирует и НЕ откатывает — только пишет точное ТЗ, валидирует отчёт, отчитывается владельцу.
2. **Один шаг → отчёт → стоп.** Владелец решает следующий шаг.
3. Работать только в `md-starter/packages`.
4. Generic-ось: в shared — без доменных слов property/value/entity; правильное место (util→`@md-code/utils`, component→`components`, section→`sections`, общая логика→`report-shared`).
5. Коммит — владелец, по фазе, только PATCH-бампы. Публикация — только по явной команде «публикуй».
6. Законы отображения — `memory/repo/visual-acceptance-criteria.md` (3f/3g/3h): column law, wall law, one-alpha law, hover source.

## Окружение / pnpm (ВАЖНО — смена направления)

- Раньше было: «pnpm сломан — всё через node напрямую». **Теперь: уходим от этого, pnpm должен работать — его надо починить.**
- Диагноз (на текущий момент):
  - `node` на PATH есть (v26.3.0): создан симлинк `/home/legion/.local/bin/node → /home/linuxbrew/.linuxbrew/bin/node` (он же чинит async-раннер сабагентов).
  - `pnpm` **НЕ на PATH** (`command not found`); бинарь в `/home/linuxbrew/.linuxbrew/bin/pnpm` (v10.8.1). pnpm — node-скрипт (`#!/usr/bin/env node`), при рабочем node должен запускаться.
  - Вероятный фикс: симлинк `/home/legion/.local/bin/pnpm → /home/linuxbrew/.linuxbrew/bin/pnpm` (тот же паттерн) ИЛИ добавить `/home/linuxbrew/.linuxbrew/bin` в PATH. После этого проверить `pnpm install` в монорепо — может всплыть вторая проблема (registry / lockfile / workspace).
- Сабагенты: `subagent` с agent `developer`, `async:true`, `cwd=/home/legion/Documents/fun/md-starter`, модель `deepseek/deepseek-flash`.

## Как проверять

- Тесты: `node node_modules/vitest/vitest.mjs run --no-file-parallelism` (после починки pnpm — `pnpm test`).
- Typecheck: `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`.
- Предсуществующая ошибка (НЕ чинить в рамках W2): `TS2307 Cannot find module '@md-code/sections/code-diff/model'` — в sections нет `dist/types/default/data-display/CodeDiff/model/index.d.ts`. Она на HEAD и не введена W2a.
