# PLAN X — полный план исправлений (по приказу владельца)

Работаем ТОЛЬКО в md-starter/packages. Внешние /fun originals — OUTDATED, не поддерживаем,
не редактируем, не тестируем. Бампы только PATCH.
Каждая фаза = отдельный коммит после личной верификации (tsc + vitest + браузер/пиксели).
Агенты: ТОЛЬКО coder-agent model="DeepSeek V4.1 Flash (deepseek)", МАКСИМУМ 2 параллельно,
без git-записей. pnpm сломан — node/npm напрямую.
Скептическая приёмка каждого агента: A) рабочий ли UI-код (браузер), B) насколько GENERIC,
C) где лежит (компонент → components, секция → sections, утилита math/evidence → @md-code/utils).

## X-A — GENERIC-правило колонки (закон 3f в memory/repo/visual-acceptance-criteria.md)

ОДНО правило внутри generic-компонента колонки CodeDiff (packages/sections):
смежные строки с ИДЕНТИЧНЫМ нормализованным текстом (100%; 99% = разные) сливаются
в ОДНУ строку колонки. В ЛЮБОЙ колонке (код/снапшот/матч/дерево), любой вкладке, любом отчёте.
Следствия автоматом: один вход/выход ленты на слитую строку → смежные одинаковые caption+tone
делят ОДНО плато на коридор (высота = объединённый span, напротив своих строк, не свисает),
ОДНА подпись. Разные концы остаются веером отдельных рукавов (лево 4→право 5, 5→6, 6→7 как сейчас).
Парование (ось 1) не трогаем — W2G data-fusion остаётся отменённым; цепочки хранят свои id/ends;
hover `min` светит только свою цепочку через общий блок (group-aware hot mapping).
5-колоночный пример: col1 A≠B две строки → веер; cols 2-4 одинаковые X,X → одна строка каждая →
прямые полосы; col5 C≠D → веер. На коридор: один блок, одна подпись.

Корень: captions приходят per-segment/per-position одинаковыми (uu PairDiff.correspondencesOf :179,
collect.ts perStep/per-param; eu links.ts/values.ts), рисуются отдельными лейнами.

Решение — ТОЛЬКО на уровне рендера, downstream от resolveLanes/adaptLegacyBoard:
1. `ribbon/hooks/position.ts` (allocate/pack): в коридоре группировать лейны с одинаковыми
   `shape.label` + `tone` и смежными natural-спанами. Группа получает ОДИН слот
   (толщина = объединение строк, минимум LABELED_FLOOR), одну подпись по центру.
2. `ribbon/scene.ts` + `ribbon/svg.ts` (commitScene): рисовать ОДИН path группы
   (ends = объединение строк членов по колонкам, плато = слот группы). Члены остаются
   в сцене для hit-test/hover, но не рисуются отдельно в холодном состоянии.
3. Hover: word-narrowing сохраняется — при hot-члене поверх группы рисуется hot-path
   только этого члена (group-aware hot mapping в sceneOf/commitScene/focus).
4. Плюрализация подписи группы при N>1: маленький helper в sections
   (`parameter type`→`parameter types`, `return`→`returns`, `value · 50%`→`values · 50%` —
   плюрализуем первое слово до ` · `). Данные не меняем.
5. `ribbon/geometry.ts` (иконки действий) читает ту же grouped-сцену.
6. extent/band: nhóm занимает один слот → нужная полоса меньше; extentOf пересчитывается сам.

НЕ трогать: resolveLanes, segmentPairs, pairLinesByText, columns/*, rows/* (код-колонки).
Тесты: обновить position.test (f/g/i — подписи на ГРУППУ), contract.test:121,
ribbon-contract (один path на ВИДИМУЮ ленту/группу), hover-тесты (narrowing жив),
row-bounds extent. Закон парования (model.test W2R a/b/c) обязан пройти БЕЗ изменений.
Новые тесты: 3 соседних одинаковых caption → 1 группа/1 подпись/1 path; разные caption рядом → раздельно;
hover слова внутри группы → hot только член; колонки не двигаются.

Приёмка (браузер, bound/clamp): код-колонки идентичны W2R; returns — один блок на 3 строки;
parameter types — один блок; hover `min` → только его пара; bound/clamp НЕ слиты в одну пару.

## X2 — Пагинация вместо «first 400 of 847 — use the filter»

Корень: PairScreen.tsx (uu/eu/cu) `visible.slice(0, 400)` + надпись-заглушка.
Решение: общий компонент Pagination в @md-code/components/report-ui;
страницы по 100, «← prev · page X / Y · next →», сброс страницы при смене фильтра,
авто-страница для текущего finding. Убрать лимит 400 и надпись полностью.
Проверить FindingsScreen uu/eu/cu — если рендерит весь список, пагинировать так же.

## X3 — Фильтры findings всегда дают 0

Корень (uu/eu/cu FindingsScreen.tsx:32): `decision.signals` — МАССИВ строк,
а `scoreOf` индексирует его как объект по ключу → всегда undefined → 0 →
любой ползунок >0 отсекает ВСЁ.
Решение: `scoreOf = (signals ?? []).find(s => s.key === key)?.score ?? 0` (3 файла).
Cluster-строки без decision — не отсекать ползунками (exempt).
Вынести предикат в чистую функцию + юнит-тесты (ползунок 0.5 пропускает score 0.8, режет 0.2;
пустые signals; cluster exempt). Проверка в браузере: двигаю ползунок — список фильтруется, не обнуляется.

## X4 — Self-comparison: один и тот же компонент ≠ дубликат (TS identity)

Корень cu: per-file AST без чекера; библиотечные теги (Radix TooltipPrimitive.Trigger,
ToggleGroupPrimitive) не резолвятся (react.ts:259 excludes node_modules/.d.ts) →
два использования одного импорта выглядят одинаковыми деревьями → «дубликат».
Корень eu: aliasOf сравнивается ТЕКСТОМ имени (decision-maker.ts:78), identity символа нет.

Решение cu:
1. В buildTree/parseParts штамповать import-identity узла: moduleBindings + resolveModuleName
   (workspace) или spec+exported (node_modules) → `resolvedFrom {file|spec, name}`.
2. Новый фильтр filter/same-import.ts в FILTERS (main.ts:38): оба кандидата резолвятся
   в ОДНУ декларацию (или один пакет+export) → пару отбросить. Это ИСПОЛЬЗОВАНИЕ, не дубль.
Решение eu:
1. В normalizer сохранять resolvedDeclaration {file,pos} через существующий ts-morph checker
   (getSymbol→getAliasedSymbol→getDeclarations).
2. Фильтр filter/same-symbol.ts + guard в matchPairs (main.ts:203) и candidates.ts:48.
Тесты: NOT_duplicates фикстуры — два использования одного примитива (mock .d.ts пакет),
два алиаса одного типа → 0 пар; реальные дубликаты по-прежнему находятся.

## X7 — FA: Nodes показывает граф, Code Roles — пустой; разные сущности

Корень: два графа на РАЗНЫХ join-ключах. Nodes = folder-graph (graph-edges.ts: принимает
role- И node-entries, резолвит через homes). Code Roles = role-graph (graph-roles.ts:56:
ТОЛЬКО entry.type==="role" с литеральным slug) → правила с node-entries или чужими ролями,
хомящимися в папке, дают 15 стрелок на Nodes и 0 на Code Roles.
Плюс: «N roles» на Nodes считает ПАПКИ (мислейбл Overlays.tsx:73); «46 in repo» = кандидаты,
«121 files» = файлы (разные метрики, не подписаны); role-examples.ts:41 без fileFacts → недосчёт.

Решение:
1. graph-roles.ts: node-typed where-entries → рёбра через rolesAtNode (graph-helpers.ts:63);
   target-папка → атрибутить ролям, хомящимся в ней. Один смысл графа на обеих вкладках.
2. where.ts:32: валидировать {role:X} против объявленных slugs → unplaceable/notice, не тихий висяк.
3. Overlays StatusLine: на Nodes «folders», на Code Roles «roles» (передавать label).
4. role-examples.ts: передать fileFacts в classifyRoles (как движок).
5. Подписи метрик: Code Roles «N pieces · M files», Nodes «M files» — явно разные сущности.
Тесты: роль с node-typed правилами получает рёбра; счётчики совпадают с движком; лейблы верные.

## X5 — Бенчмарки скорости (baseline ДО оптимизации)

scripts/bench.mjs в каждом из 4 пакетов + общий генератор синтетического корпуса
(N файлов: 200 / 800 / 2000; функции/типы/компоненты/роли). Метрики: wall-clock скана,
peak RSS, время «пер-save» (rule path: create+lint одного файла на прогретом каталоге).
Результаты → reports/bench/<pkg>-baseline.json. Perf-тесты vitest с щедрыми бюджетами
(ловят регрессии, не флакуют на CI-нагрузке). Замерить baseline лично.

## X6 — Оптимизация в разы (цель: eslint-extension показывает косяк сразу)

По импакту (данные разведки):
1. eu O(n³)→O(n²): byNameIndex + heritage-клозуры ОДИН раз на прогон (matcher/heritage.ts:60),
   не на каждую пару. Предвычислить nameSet/typeMap/brandSet на entity (properties.ts:88).
   Дешёвый префильтр (size-ratio + name-Jaccard) ДО matchSignals; объединить matchPairs
   и findCandidates в один проход.
2. FA: project.ts:116 spread→push (O(k²)→O(k)); findReferences — лениво/батчем
   (usage.ts:16: только когда правило реально фильтрует по references); slim PROJECT_INDEX
   (без descendants/snippets, без циклов на fileFacts); один сбор кандидатов на файл
   (depthCache/PROJECT_INDEX/pipeline делят); collectExamples читает индекс, не реклассифицирует.
   Цель RAM: <2GB на корпусе 2000 файлов.
3. uu: префильтр SIZE_RATIO+kind-multiset в matchPairs (main.ts:203, паттерн уже есть в
   matchAppPairs); sitesOf/countsOf предвычислить на кандидата (structure.ts:85).
4. cu: tag-bag Dice + size-ratio ДО alignTrees DP; кэш chainList/form-строк на кандидата.
5. Rule path (uu/eu/cu): process-level мемо каталога+нормализованных канонов по mtime
   (index.ts create: сейчас JSON.parse каталога НА КАЖДЫЙ файл). Цель per-save <100ms
   на корпусе md-starter.
6. (Если мало) worker_threads пул на pair-матрицу / per-file checks.

Приёмка: повторный bench → ускорение в разы (зафиксировать числа до/после в reports/bench),
все тесты зелёные, findings НЕ потеряны (сравнение наборов пар до/после на фикстурах),
RAM FA падает кратно.

## X-H — GENERIC evidence-масса в @md-code/utils + гейт в uu/cu (НОВОЕ, приказ владельца)

Закон: 1–2 повторяющихся элемента по умолчанию НЕ делают функцию/компонент дубликатом.
Решение — МАССА доказательств, не доля.

Ядро (packages/utils/evidence/, subpath @md-code/utils/evidence, чистый ESM, 0 deps):
- accumulate.ts: saturate, combine, coverageScore, weighed, meanOf, clamp01 (перенос из uu/evidence.ts)
- runs.ts: runDiscount, runPieces ({position, form})
- mass.ts: effectiveMass(observations, {runDecay}) — масса ПОСЛЕ run-discount; hasEnoughEvidence(mass, min)
- display.ts: percentOf, correspondence, pieceWord, MIN_CORRESPONDENCE
- types.ts + index.ts; тесты packages/utils (сатурация, run-discount, mass 1/2/3, границы)
- version 0.0.1 → 0.0.2 (PATCH), exports + typesVersions по образцу ./text

uu: evidence.ts → re-export generic + доменные RELIABILITY/GROUP_WEIGHT (импорты ~15 файлов не менять);
constants.ts +MIN_EVIDENCE_PIECES (GATE_LIMITS), +VETO.ThinEvidence в DUPLICATE_GATES И SIMILAR_GATES;
decide() +1 veto (сумма effectiveMass по группам, между группами discount не применяется);
vocabulary/gates.ts предложение. Пороги/существующие гейты НЕ трогать.

cu: новый evidence.ts (импорт generic + DOM-таблица надёжности); decide() +vetoes-инфраструктура
по образцу uu + гейт массы на оба тира (structure pairs {position: docOrder, form: tag});
однострочники (≤2-3 значимых узла) не проходят никогда; убрать ренормализацию-вверх пустых групп мелочи.

Приёмка: optStr/isTeamKey/isPractitionerId (скриншоты) → НЕ finding; bound/clamp, money/cash → проходят.

## X-I — eu VALUES: ложные 100% duplicate + подсветка keys вместо values (скриншоты владельца)

Диагноз (код подтверждён):
1. `normalizer/value-tree.ts:80-82`: shorthand `{ list, get, … }` → leaf `{kind:"opaque", text:"ref:list"}`.
   В matcher/values.ts walk() opaque сравнивается ПО ТЕКСТУ → ref:list === ref:list → «совпало».
   Но это ССЫЛКА на переменную, не значение. Два разных роутера с разными наборами ссылок
   (allergiesRouter vs NOTHING_TAKEN, documentsRouter vs ctx/text) получают positional renamed-copy
   сравнение: ref-тексты разные, но walk возвращает… — проверить: скриншоты дают Values 100%,
   значит либо positional-ветка считает контейнеры, либо opaque-ref матчится как function-marker.
   ЗАКОН (уточнён владельцем): ссылки (ref:*) — не значения САМИ ПО СЕБЕ, но их нужно
   ПОЛУЧИТЬ, если возможно: резолвить символ через существующий ts-morph project/checker
   (getSymbol → getAliasedSymbol → declaration → initializer → buildTree рекурсивно,
   с защитой от циклов и бюджетом глубины). Импортированная константа = её реальное
   значение участвует в матчинге (два роутера, ссылающихся на ОДИН объект → identical
   по разрешённым значениям; ссылающиеся на РАЗНЫЕ объекты → разные деревья → не копия).
   Только если резолв НЕВОЗМОЖЕН (параметр, вызов, динамическое выражение, внешний пакет
   без исходника) — leaf выкидывается из value-матчинга (не matched, не identical,
   не counted). Пара из одних нерезолвимых ссылок = hasEvidence:false, НИКАКОГО duplicate.
   Нерезолвимый ref НИКОГДА не матчится по тексту ref-имени (текущий баг).
2. `matcher/values.ts:85` renamed-ветка: одинаковая арность + мало общих ключей → позиционное
   сравнение i-го с i-м. Для наборов ССЫЛОК это ложная копия. positional разрешён только когда
   с обеих сторон есть РЕАЛЬНЫЕ значения (primitive-листья), не для ref/function-only деревьев.
3. `report/matchers/values/model.ts` + `data/values.ts linesOfLeaves`: якорь ищется indexOf(text)
   по строке. Для leaf `7` в строке `"7": 7,` indexOf находит ПЕРВОЕ вхождение — В КЛЮЧЕ.
   Скриншот 4: подсвечены keys "7","14","30","90", а не values. ЗАКОН: якорь значения —
   ПОСЛЕ двоеточия ключа (для object-entries искать value-спан, не первое вхождение текста);
   для shorthand якорь = сам идентификатор, но такие листья больше не рисуются как value-пары (п.1).
4. Гейт массы X-H применить и к eu values: identical требует ≥ MIN реальных value-листьев.

Приёмка (БРАУЗЕР, обязательно): allergiesRouter↔NOTHING_TAKEN, documentsRouter↔ctx,
documentsRouter↔text → НЕ duplicate (вообще не finding или extract/max similar без values-100%);
DATE_PRESET_DAYS↔DATE_PRESET_DAYS → подсветка на VALUES (7,14,30,90,null справа от двоеточия),
keys не подсвечены; истинные renamed-копии конфигов с реальными значениями → по-прежнему duplicate;
два объекта, ссылающихся на одну импортированную константу → резолв даёт identical (тест-фикстура).
Тесты: unit на walk (нерезолвимый ref-only → no evidence; резолвимый ref → реальное дерево),
linesOfLeaves (key vs value span), фикстуры скриншотов.

## X-J — ignoredProperties: один источник истины decision-maker → UI (все вкладки, uu/eu/cu)

Баг (скриншот vitalSchema↔vitalSetSchema): config `ignoredProperties: ["id","name",…]`
(eu config.ts:70 мапит в ignoredMembers), матчер исключает id из скоринга, НО report-модели
(properties/methods/values rows + links) строятся из СЫРЫХ entity → UI рисует id красной
корреспонденцией. Рассинхрон decision-maker ↔ UI.
ЗАКОН: decision-maker/explain отдаёт в payload ЭФФЕКТИВНЫЙ набор сравниваемых членов
(или ignored-набор); ВСЕ report-модели и links во ВСЕХ вкладках uu/eu/cu потребляют ТОЛЬКО
его. Ignored-член: нет корреспонденции, нет ленты, нет красной метки нигде; строка кода
остаётся обычной (легенда «no ribbon = nothing compared here»). UI ничего не додумывает.
Фикс GENERIC на слое decision/explain, не на одном экране.
Тесты: ignoredProperties [id,…] → ни в одной вкладке/модели нет id-корреспонденции;
eslint-вывод и overview согласованы; без ignored — прежнее поведение.

## X-K — тиры → eslint severity: duplicate→error, similar→warn (uu/eu/cu)

Переименовать ПОВСЮДУ: thresholds-ключи, TIER-enum, бейджи/лейблы отчёта, vocabulary, CLI:
duplicate → error (КРАСНЫЙ), similar → warn (ЖЁЛТЫЙ).
ESLint-правило: finding error-тира → severity 2 (красный в терминале), warn-тира → 1
(жёлтый warning). ПРОВЕРИТЬ реальным eslint-прогоном по фикстуре с оба тира: в консоли
error красные, warn жёлтые. Если error threshold == warn threshold → ВСЁ error.
Карта тиров (приказ владельца): duplicate → error; extract → ERROR; part → ERROR;
similar/weak → warn; missing → warn (рекомендация «вынеси общий util», не копия);
trash → warn (рекомендация «инлайнь пустышку», не копия).
Старые/неизвестные ключи конфига: ЯВНАЯ ОШИБКА, без угадывания и без migration-подсказок
«renamed to». Текст ошибки просто перечисляет ДОСТУПНЫЕ сущности/ключи и что каждый значит
(валидный словарь конфига с описаниями). Не додумывать, что хотел пользователь.
Отчёт (HTML) тоже: Error красный / Warn жёлтый, термины единообразно во всех экранах.

## X-L — FA: role→entity, invariant→rule ПОЛНЫЙ rename + architecture.yaml новый формат

codeRoles → entities; where {role} → {entity}; $codeRole → $entity; roleHomes → entityHomes;
вкладка «Code Roles» → «Entities»; файлы/папки code-roles→entities, pipeline-roles→
pipeline-entities, report data roles→entities, CLI-строки, vocabulary — ВСЁ на entity.
invariants → rules: вкладка «Rules», файлы, фильтры, строки. Старых ключей не поддерживать:
явная ошибка «codeRoles renamed to entities» / «invariants renamed to rules».
md-starter architecture.yaml переписать на новый формат. Тесты/фикстуры обновить.
Неизвестный ключ в architecture.yaml → явная ошибка со списком доступных секций/полей
и их значением (без угадывания «renamed to»).

## X-M — shared-размещение + полный self-scan и фикс конфликтов

Перенос shared: молекулы (code preview, graph, folder structure, filters/sorting UI-элементы)
→ packages/components; если импортит другие молекулы или имеет API → packages/sections;
утилиты (math/evidence) → packages/utils. Никаких дубликатов — проверять uu/eu/cu.
Затем прогон uu/eu/cu/FA по ВСЕМ папкам md-starter/packages и фикс findings переносом
общего кода (как можно больше). Отговорок «не хватает font/токенов» НЕТ — packages/styles
README.md — библия, всего хватает. Решения принимать сам, мелкие затыки не останавливают.
Финал: подробный отчёт владельцу о всей проделанной работе.

## Волны (макс 2 агента, непересекающиеся файлы)

1a: X-H ядро utils/evidence + тесты            | 1b: X-B FA граф-роли (data/graph-roles.ts, graph.ts, panes)
2a: X-H гейты uu+cu (после 1a)                 | 2b: X-C+X-D пагинация+фильтры (FindingsScreen/PairScreen ×3, report-ui)
3a: X-A колонка sections (после 2b по бандлам) | 3b: X-E self-comparison cu/eu (playgrounds/normalizer/filter)
3c: X-I eu values (value-tree/walk/model/links) — можно параллельно с 3a (разные пакеты)
4a: X-J ignored sync (explain/модели uu/eu/cu)  | 4b: X-K severity error/warn (после 4a, те же файлы)
5:  X-L FA entity/rule rename + architecture.yaml (один агент, большой)
6:  X-M shared-перенос + self-scan всех папок + фикс конфликтов (волнами по 2)
7:  X-F бенчмарки → X-G оптимизация (eu O(n³), FA refs/slim, префильтры, catalog memo)
После каждой волны: личная верификация A/B/C + rebuild sections→bundles→overviews + коммит.

## §X-N. Скрипты, качество и кеш (W4)

Цель: ДВЕ команды линта (`pnpm lint` — ошибки в консоль, `pnpm lint:overview` — то же самое
плюс четыре HTML-страницы) и честный кеш turbo. Ниже — что реализовано, что осталось.
Статус `[x]` — проверено на стенде вне репо (копия без `apps/`, `.next`, `.keystone`, `dist`,
`reports`), `[ ]` — открыто. Правки только в корне (`package.json`, `turbo.json`, `.gitignore`)
и в `packages/**`. Правил линта не изобретаем: стандарт в `packages/eslint/base.js`
(`no-explicit-any: "error"`, запрет `eslint-disable*`).

### N1 — `pnpm lint`: два прохода turbo, четыре продукта как eslint-правила
- [x] Ровно две корневые команды: `pnpm lint` и `pnpm lint:overview`. Обе гоняют весь линт воркспейса.
- [x] Фаза 1 — `turbo run lint --continue`: обычные правила пакетов (`eslint .`, у
      `components`/`sections`/`styles` ещё `stylelint` + `tsc --noEmit`). Продуктовых правил здесь НЕТ.
- [x] Фаза 2 — `turbo run lint:products --filter=@md-code/follow-architecture`: ОДИН eslint-процесс
      на весь репо с четырьмя продуктами как правилами (`md-code/follow-architecture`,
      `md-code-utils/utils-uniqueness`, `md-code-entities/entities-uniqueness`,
      `md-code-components/component-uniqueness`).
- [x] Почему два прохода, а не одна инвокация: правило FA строит состояние от корня репо
      (~13 ГБ, ~22 мин на полном репо). В одной задаче оно шло бы параллельно с восемью пакетными
      линтами (`concurrency: "4"`), а раньше — семь раз сразу (по одному на каждый пакетный конфиг,
      куда был вписан `packages/eslint/architecture.js`).
- [x] Конфиг продуктов — `packages/follow-architecture/eslint.products.config.mjs`: он берёт
      правило FA из `packages/eslint/architecture.js` и продукты из devDeps FA, поэтому lockfile не меняется.
      `--filter` обязателен: без него turbo создаёт задачу `lint:products` в КАЖДОМ пакете.
- [x] Из пакетных конфигов (`components`, `sections`, `styles`, `uu`, `eu`, `cu`) и из
      `packages/follow-architecture/eslint.config.mjs` правило FA убрано: пакетный линт больше не сканирует репо.
- [x] Опции правил = прежние опции `scan`: uu `utilsFolder: ["packages/utils"]`,
      cu `componentsFolder: ["packages/components/atoms","packages/components/molecules","packages/sections"]`,
      eu `roots: ["."]` (весь репо, как `--roots .` у старого скана). Парсер без type-aware режима:
      правила разбирают исходники сами.
- [x] Удалено: задача turbo `scan`, скрипты `scan` в четырёх продуктах, корневой `reports`,
      `scripts/scan-artifact.mjs`, `scripts/lint-overview.mjs`. CLI (`bin`) продуктов остались —
      это движок, но в lint-конвейере их нет.
- [x] Выход: находка в ЛЮБОЙ из двух фаз → ненулевой код у обеих команд (один и тот же скрипт,
      код первой упавшей фазы). Чистый репо → 0.
- [ ] Легаси-долг самого репо (~941 находка на момент разведки, из них ~305 «has no entity») —
      отдельная задача; `pnpm lint` на текущем коде красный по этой причине.

### N2 — Prettier везде
- [ ] `.prettierrc` в корне репо + `.prettierignore` (`node_modules`, `dist`, `.turbo`, `reports`,
      `coverage`, `*.bundle.*`, снапшоты/фикстуры с намеренным форматированием).
- [ ] `pnpm format` = `prettier --write .` по ВСЕМУ репо.
- [ ] `pnpm format:check` = `prettier --check .`; в `check:all` входит, в `lint` — нет.
- [ ] prettier-скрипты и конфиг во ВСЕХ пакетах; версию не бампать.

### N3 — `check:all`: одна команда
- [ ] `pnpm check:all` = ОДНА инвокация turbo: `turbo run build typecheck lint lint:products format:check test`.
- [ ] объявить в `turbo.json` отсутствующие задачи: `typecheck`, `format:check` (`lint` и
      `lint:products` есть); `lint` кешируется без `outputs` — только логи.
- [ ] кеш ПО КАЖДОМУ ПАКЕТУ: `inputs` задачи = файлы пакета + workspace-зависимости (`^build`),
      из `inputs` исключить `reports/`, `dist/`, `.turbo/`, `*.html`-артефакты.
- [ ] `check:all` при падении любого гейта возвращает ≠0 и печатает, какой пакет/задача упала.

### N4 — `lint:overview`: HTML рисует САМО правило, а не CLI
- [x] `pnpm lint:overview` — те же две фазы, вторая — `turbo run lint:products:overview`.
- [x] Переключатель — переменная `LINT_OVERVIEW` (`0`/`1`), ЗАШИТА в текст двух скриптов
      `packages/follow-architecture/package.json`. Поэтому она попадает в хеш задачи turbo вместе
      с именем задачи: у `lint:products` и `lint:products:overview` разные хеши, кеш не смешивается.
- [x] HTML пишется из правила, без CLI и без внешних скриптов:
      FA — `packages/follow-architecture/config-report.ts` (уже было), uu/eu/cu — новые
      `packages/{utils-uniqueness,entities-uniqueness,component-uniqueness}/overview.ts`, которые
      копят находки по файлам и на выходе из линта отдают их в `report/user-report` продукта. Запись атомарная
      (`<path>.tmp` + `rename`), поэтому параллельные прогоны не оставляют обрезанный файл.
- [x] Файлы — в корне `reports/`:
      `reports/utils-overview.html`, `reports/entities-overview.html`,
      `reports/component-overview.html`, `reports/architecture-overview.html`.
      При повторном запуске заменяются. `reports/*-overview.html` и `reports/*-catalog.json`
      в `.gitignore` (трекнутые файлы в `reports/` не тронуты).
- [x] JSON-каталоги продуктов (`reports/{utils,entities,component}-catalog.json`) пишутся и в
      обычном режиме (правило обновляет каталог, чтобы сравнение было по свежим данным) и
      объявлены в `outputs` ОБЕИХ задач.
- [x] eu-страница (`entities-overview.html`) подключена тем же способом (подтверждение владельца
      получено после EU-FINISH): `packages/entities-uniqueness/overview.ts` + `overviewPath` в
      опциях правила. Ограничение: правило eu отдаёт наружу только `confidence`/`tier`/`reason`
      пары, поэтому на странице нет разбивки по сигналам (`decision.signals`), которая есть у
      CLI-отчёта, — это отдельная задача (прокинуть decision в comp).

### N5 — кеш turbo и инкрементальность
Критерии приёмки и что проверено на стенде:
- [x] **(а)** повторный прогон `lint:products:overview` — `cache hit`, `FULL TURBO`, ~30 мс.
- [x] **(б)** `outputs` объявлены честно и восстанавливаются из кеша: удалили весь `reports/` →
      `cache hit` → четыре HTML и три каталога вернулись на место (29-31 мс).
- [x] **(в)** переключатель HTML участвует в ключе: `lint:products` (консоль) и
      `lint:products:overview` имеют РАЗНЫЕ хеши; консольный кеш восстанавливает ТОЛЬКО каталоги, без HTML.
- [x] **(г)** изменение одного файла в `apps/**` меняет хеш задачи продуктов (пересчёт), возврат
      файла в исходное состояние — снова `cache hit`. `inputs` задач: `$TURBO_ROOT$/packages/**`,
      `$TURBO_ROOT$/apps/**`, `architecture.yaml`, `pnpm-workspace.yaml`, минус `dist`, `node_modules`,
      `reports`, `tests` внутри пакетов.
- [x] `turbo.json` `build.outputs` включает `dist/**` — иначе сборка из кеша оставляла бы пустой
      `dist` и продуктовый eslint не смог бы загрузить плагины.
- [ ] каталоги продуктов содержат `generatedAt` (`new Date().toISOString()`), то есть байт-в-байт
      стабильными не являются. На кеш это не влияет (восстанавливается ровно закешированный файл),
      но критерий «каталог стабилен при прогоне без изменений» требует убрать volatile-поле —
      отдельная задача (uu `utils.ts writeCatalog`, проверить eu/cu).

### N6 — приёмка (exit-коды и тайминги)

| команда | ожидание |
|---|---|
| `pnpm lint` | находки в консоль; на текущем (легаси) репо exit ≠ 0; на чистом стенде exit 0 |
| `pnpm lint:overview` | то же + HTML в `reports/`; при находках exit ≠ 0 |
| `pnpm lint` / `pnpm lint:overview` (второй прогон) | задачи из кеша, `FULL TURBO`; HTML восстанавливаются |
| изменение одного файла | пересчитывается только задача продуктов; пакетные линты — `cache hit` |
| `pnpm check:all` | exit 0 (build+typecheck+lint+lint:products+format:check+test) — после N2/N3 |

- [x] тайминги стенда: фаза 1 (пакетные линты) ~20-26 с, фаза 2 на полном стенде ~6.5 мин
      (правило FA — доминанта), повторный прогон каждой задачи — из кеша.
- [ ] `--max-old-space-size=13312` в двух продуктовых скриптах — ВРЕМЕННО, пока FA не перестанет
      строить состояние на весь репо; после работ по памяти (`X-G`) убрать.
