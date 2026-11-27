# План: md-starter → публикуемая дизайн-система + npm-пакеты тулз

Дата: 2026-11-19. Статус: **в исполнении**.

## Цель

Монорепозиторий с групповыми пакетами (`styles`, `utils`, `components`, `sections`),
subpath-импорты вида `@md-code/components/button`, полный tree shaking (главный критерий —
итоговый production bundle потребителя, а не размер node_modules), публикация в npm.
Закон стилей — `packages/styles/README.md`: компоненты максимально переиспользуемые,
агностические к темам, инверсия тем работает без правок компонентов.

## Зафиксированные решения

| Вопрос | Решение |
|---|---|
| Атомы/молекулы | Явные папки `components/atoms/`, `components/molecules/`. Атом не импортирует другие компоненты (аккордеон импортирует Typography → молекула) |
| Секции | Группируют пачку молекул + api/graphql. Секция = молекулы + данные |
| Keystone | **Временно весь keystone-специфичный код выкидывается в `apps/_template-keystone`**: и `components/keystone`, и все секции, привязанные к keystone/graphql или импортирующие его. В `packages/components` остаются только чистые компоненты |
| code-diff | Переписывается из git-репозитория в обычную **секцию** внутри `packages/sections` |
| Движки | `follow-architecture`, `entities-uniqueness`, `component-uniqueness`, `utils-uniqueness` кладутся прямо в `packages/*` как обычные пакеты (будущие npm-пакеты). Оригинальные репозитории не меняются — работаем с копиями |
| Сборка | **Полностью Vite** Library Mode (multi-entry, ESM, Rolldown через `build.rolldownOptions`); tsc только для деклараций (`dist/types`). Next-приложения остаются на Next |
| Subpaths | Плоские per-component: `@md-code/components/button`, `/dropdown`, … Без обязательного корневого barrel |
| Репорты тулз | Пребилд HTML при публикации (рантайм-esbuild убирается) → react/components/esbuild = devDependencies eslint-пакетов |
| peerDeps | `react/react-dom >=18 <20`, `styled-components >=6 <7` — одна копия у потребителя |
| utils | Один пакет: чистые subpaths (`/text`, `/date`, …) + `/hooks`; moment заменяется при переписывании |
| recharts | Попадает в бандл **только** если графики реально импортируются приложением — проверяется фактически |
| Apollo | Пока оставляем как есть, разберёмся позже |
| architecture.yaml | Пока **не трогаем** — сначала разбираемся с кодом md-starter, правила продумываем потом |

## Фазы

### Фаза A — очистка packages (текущая)
1. ✅ peerDependencies: react/react-dom/styled-components → peer+dev в
   `components/sections/styles/utils/native`; одна физическая копия sc@6.3.9;
   сборки tsc зелёные.
2. Вынести `components/keystone` → `apps/_template-keystone`.
3. Вынести keystone/graphql-связанные секции → `apps/_template-keystone`.
4. Почистить deps `@md-code/components` и `@md-code/sections` от keystone-пакетов.
5. Починить wiring линта (`require` ESM-движка падает `Unexpected token 'export'`).

### Фаза B — структура и Vite
6. Инвентаризация чистых компонентов → `atoms/` vs `molecules/` (по факту импортов).
7. Vite Library Mode per-package: multi-entry по компонентам, ESM, external
   react/react-dom/styled-components/`@md/*`; декларации `tsc --emitDeclarationOnly`.
8. Плоские exports + `sideEffects: false` + `files: ["dist"]`.
9. Импорты по репо → субпути; barrels убрать.
10. utils: pure/hooks subpaths, замена moment.

### Фаза C — стили и переиспользование
11. Миграция theme-контракта по README §5 (пары сущностей, shadows по зонам,
    interaction-состояния, geometry.shape, статусы → темы из semantics).
12. Максимальная переиспользуемость: повторяющиеся куски → компоненты,
    композиции → молекулы, данные → секции.

### Фаза D — тулзы
13. Копии движков → `packages/*`; code-diff → секция в `packages/sections`.
14. Пребилд репортов; UI репортов на `@md-code/components` + собственная тема
    (доказательство внешней темы).
15. Дедуп утилит тулз → `@md-code/utils`.

### Фаза E — публикация
16. Changesets (независимые версии), CI: typecheck/lint/test/build/exports-check.
17. Внешнее Vite-приложение на packed-tarballs: критерии tree shaking —
    в бандле только используемое; **recharts отсутствует без графиков**;
    react/styled-components не дублируются; кастомная тема работает.
18. Публикация: styles → utils → components → sections → движки → eslint-пакеты.

## Критерии приёмки (итог)

- В JS-бандле внешнего приложения только реально используемые компоненты/утилиты.
- recharts/тяжёлые deps отсутствуют, если графики не импортированы.
- Одна копия react и styled-components; темы потребителя работают.
- Все exports указывают на существующие файлы; TS резолвит все субпути.
- Production build собирается из внешнего проекта, не из этого монорепо.
