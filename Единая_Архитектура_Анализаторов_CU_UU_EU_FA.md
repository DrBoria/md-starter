# **Единая доменно-слепая архитектура статического анализа для CU, EU, UU и FA поверх @md-code/eslint-plugin и @md-code/utils**

Данная спецификация с нуля проектирует единую модульную архитектуру статического анализа для четырёх продуктов — Component Uniqueness (CU), Entities Uniqueness (EU), Utils Uniqueness (UU) и Follow Architecture (FA) — полностью заменяя ошибочный документ Архитектура\_Поиска\_Дубликатов\_И\_FA. В новой модели границы трёх уровней абсолютно непроницаемы: @md-code/utils является исключительно stateless-библиотекой (без состояния, драйверов и схем БД), включающей универсальные двусторонние нормализаторы и денормализаторы (Tailwind \<-\> CSS, Styled-Components \<-\> CSS, SCSS \<-\> CSS, React/Vue/Angular \<-\> HTML, TS-функции \<-\> каноническое AST-дерево), чистые структуры TypedArray/CSR, стандартизованное хеширование слоёв и движок оценки packages/utils/evidence (SCORING\_VERSION \= 2)1. Базовый @md-code/eslint-plugin выступает доменно-слепым оркестратором, строго соответствующим спецификации ESLint v9 Flat Config (meta, configs, rules, files, ignores)2, владельцем единой схемы SQLite WAL и бинарного снимка index.csr.bin, кроссплатформенного канонизатора путей и алиасов, однопроходного IndexRunner, error\_handler и потокового Saga-движка без каких-либо знаний о потребителях и обязательных доменных параметров.

Все четыре продукта — включая FA — унифицированы на едином каркасе из шести стадий (normalize, index, filter, matcher, decision-maker, report) и секции config, без сущности Fact и рудимента island. В памяти три прежние CSR-структуры (InvertedCSR \+ FactCSR \+ SymbolRefsCSR, 67.32 МБ на корпусе 30 000 файлов) сведены к двум доменно-слепым структурам (PostingCSR 39.14 МБ базовых массивов \+ 1.81 МБ метаданных dfRanks/stopFlags, и EdgeCSR 15.48 МБ, итого 54.62 МБ ядра CSR / 56.43 МБ с DF-метаданными — экономия 18.9% по ядру CSR и предотвращение раздувания до 96.62 МБ при попытке слияния в 1 CSR)4. Инкрементальный пересчёт при смене весов в CU и при правках architecture.yaml в FA управляется хешами слоёв: **L1 (нормализация) — общая, один хеш на все четыре продукта**, L2–L4 — у каждого namespace свои4, а architecture.yaml динамически компилируется в те же нормализаторы, динамические постинги PostingCSR, битовые фильтры и батч-эвалуатор правил без хардкода отдельных правил4. Численные ориентиры времени и памяти на корпусе 30 000 файлов отражают аналитическую инженерную модель из проектных спецификаций4 и подлежат финальной калибровке на целевом монорепозитории.

## **Три вида дубликатов из `duplicates.md` и их путь по слоям L1 → L4**

Весь документ ниже читается на трёх парах из `duplicates.md` — по одной на вид дубликата:

| Вид | Блок `duplicates.md` | Пара | Как написано |
| :---- | :---- | :---- | :---- |
| **Компонент и стили** | `<!-- Styles -->`, строки 1–65 | `PromoBox` против `PromoPanel` | 5 `styled.*`-обёрток, 12 деклараций против 12 Tailwind-классов |
| **Функция** | `<!-- Utils -->`, строки 69–146 | `calcScore` A против `calcScore` B | `if / else` и тернарники против `switch (true)` и временных переменных |
| **Сущность** | `<!-- Entity -->`, строки 151–255 | `FileContext` A против `FileContext` B | один `type`-литерал против цепочки `interface … extends` |

Все три пары проходят один путь: **L1 (нормализация) → L2 (индекс) → L3 (match) → L4 (решение)**. Ниже — что с ними делает каждый слой.

### **L1 (нормализация) → `files`, `records`, `record_blobs`, `edges`**

Кодек `@md-code/utils/normalize/` вызван один раз на файл; тап продукта пишет проекцию готовой формы в `record_blobs`. **`namespace_id` — служебный номер, а не имя продукта.** Он выдаётся базой автоматически (`namespaces.namespace_id AUTOINCREMENT`) в том порядке, в котором продукты впервые зарегистрировались в ней, и в другом репозитории у того же продукта будет другой номер. Продукт опознаётся только по **имени** (`namespaces.name`, `UNIQUE`: `uu` | `cu` | `eu` | `fa`); код не содержит ни одной записи вида `namespaceId === 1`. В таблицах ниже номера — пример для одной конкретной базы (`1 = cu`, `2 = uu`, `3 = eu`, `4 = fa`), читать их как договорённость нельзя.

`files`:

| file_id | canonical_key |
| :---- | :---- |
| 11 | `packages/components/molecules/PromoBox/PromoBox.tsx` |
| 12 | `packages/components/molecules/PromoPanel/PromoPanel.tsx` |
| 13 | `packages/utils/calcScoreA.ts` |
| 14 | `packages/utils/calcScoreB.ts` |
| 15 | `packages/api/file-context-a.ts` |
| 16 | `packages/api/file-context-b.ts` |
| 17 | `packages/components/atoms/Badge/index.tsx` |

`records` (UNIQUE(namespace_id, file_id, local_key)):

| record_id | namespace_id | file_id | parent_record_id | local_key | kind_code | name | line_start | line_end | size_metric | form_hash |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 201 | 1 (cu) | 11 | NULL | PromoBox | 219 | PromoBox | 27 | 39 | 13 | 0x7f1a2b3c4d5e6f70 |
| 202 | 1 (cu) | 12 | NULL | PromoPanel | 219 | PromoPanel | 24 | 38 | 15 | 0x7f1a2b3c4d5e6f71 |
| 211 | 4 (fa) | 11 | NULL | PromoBox | 219 | PromoBox | 27 | 39 | 13 | 0x7f1a2b3c4d5e6f80 |
| 212 | 4 (fa) | 12 | NULL | PromoPanel | 219 | PromoPanel | 24 | 38 | 15 | 0x7f1a2b3c4d5e6f81 |
| 301 | 2 (uu) | 13 | NULL | calcScore | 262 | calcScore | 1 | 15 | 15 | 0x7f1a2b3c4d5e6f72 |
| 302 | 2 (uu) | 14 | NULL | calcScore | 262 | calcScore | 1 | 20 | 20 | 0x7f1a2b3c4d5e6f73 |
| 401 | 3 (eu) | 15 | NULL | FileContext | 265 | FileContext | 1 | 42 | 42 | 0x7f1a2b3c4d5e6f74 |
| 402 | 3 (eu) | 16 | NULL | FileContext | 265 | FileContext | 60 | 70 | 11 | 0x7f1a2b3c4d5e6f75 |

`record_blobs` — `form_blob` (msgpackr + zstd) после распаковки:

| record_id | проекция (что внутри `form_blob`) |
| :---- | :---- |
| 201 | `{ tree: CanonicalHtmlTree(section > [h2, div > [Badge, span], button]), decls: CanonicalCssDecl[12], dialect: styled-components }` |
| 202 | `{ tree: CanonicalHtmlTree(та же), decls: CanonicalCssDecl[12], dialect: tailwind }` |
| 211 | `{ kind: ArrowFunction, jsx: [section, h2, div, Badge, span, button], framework: { css: { templates: 5 } }, literals: [{ kind: dimension, text: 18px, prop: padding }, …], returns: … }` |
| 212 | `{ kind: ArrowFunction, jsx: …, framework: { tailwind: { classes: [{ raw: p-[14px], known: true }, …] } } }` |
| 301 | `{ signature: calcScore(number×4): number, calls: {Math.pow: 1, Math.sqrt: 1, Math.abs: 2, Math.round: 1}, leaves: {…}, unigrams: {if: 3, cond: 7, switch: 0, let: 1}, steps: 24 }` |
| 302 | `{ signature: …, calls: {то же}, leaves: {…}, unigrams: {if: 7, cond: 0, switch: 1, let: 4}, steps: 52 }` |
| 401 | `{ shape: CanonicalEntityShape(14 members), extends: [] }` |
| 402 | `{ shape: CanonicalEntityShape(те же 14 members), extends: [] }` |

`edges` — общие отношения (без namespace); `edge_kind`: 1 import, 4 declare, 5 call, 6 read, 8 assign; `subkind`: 0 нет, 9 declare/extends, 12 call/framework, 13 call/styles:

| src_file_id | src_record_id | dst_file_id | target_symbol | edge_kind | subkind | flags |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 11 | 201 | 17 | `packages/components/atoms/Badge/index.tsx#Badge` | 5 | 12 | 0 |
| 11 | 201 | NULL | `node_modules/styled-components` | 1 | 0 | 0 |
| 11 | 201 | NULL | `open` | 6 | 0 | 0 |
| 11 | 201 | NULL | `padding` | 8 | 0 | 0 |
| 13 | 301 | NULL | `global#Math.pow` | 5 | 0 | 0 |
| 13 | 301 | NULL | `global#Math.sqrt` | 5 | 0 | 0 |
| 13 | 301 | NULL | `global#Math.abs` | 5 | 0 | 0 |
| 13 | 301 | NULL | `global#Math.round` | 5 | 0 | 0 |
| 16 | 402 | NULL | `#_B0` | 4 | 9 | 0 |

### **L2 — индекс: `posting_dict` + `postings` (в памяти `PostingCSR`)**

`key` — строка до хеша (`key_hash = blake2b64(key)`), сама строка не хранится.

`posting_dict`:

| feature_id | namespace_id | key | key_hash | df_rank | df_count | is_stop |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 101 | 1 (cu) | `cu:dom:tag:section` | 0x9c41a0b1c2d3e4f1 | 5 | 2 | 0 |
| 102 | 1 (cu) | `cu:styles:prop:padding` | 0x3c9a1d2e5f6a7b8c | 3 | 2 | 0 |
| 103 | 1 (cu) | `cu:styles:exact:display=flex` | 0x4d1a2b3c4d5e6f92 | 7 | 2 | 0 |
| 104 | 1 (cu) | `cu:fw:comp:Badge` | 0x5e1a2b3c4d5e6fa3 | 9 | 2 | 0 |
| 201 | 2 (uu) | `uu:sig:name:calcScore` | 0x6f1a2b3c4d5e6fb4 | 2 | 2 | 0 |
| 202 | 2 (uu) | `uu:cf:step:if` | 0x7a1a2b3c4d5e6fc5 | 11 | 2 | 0 |
| 203 | 2 (uu) | `uu:structure:IfStatement` | 0x8b1a2b3c4d5e6fd6 | 8 | 2 | 0 |
| 204 | 2 (uu) | `uu:structure:ConditionalExpression` | 0x9c1a2b3c4d5e6fe7 | 8 | 1 | 0 |
| 205 | 2 (uu) | `uu:structure:SwitchStatement` | 0xad1a2b3c4d5e6ff8 | 8 | 1 | 0 |
| 206 | 2 (uu) | `uu:ast:call:Math.pow` | 0xbe1a2b3c4d5e6f09 | 6 | 2 | 0 |
| 301 | 3 (eu) | `eu:member:prop:rel` | 0xcf1a2b3c4d5e6f1a | 4 | 2 | 0 |
| 302 | 3 (eu) | `eu:inherit:_B0` | 0xdf1a2b3c4d5e6f2b | 4 | 1 | 0 |
| 401 | 4 (fa) | `fa:entity:molecule` | 0xef1a2b3c4d5e6f3c | 10 | 2 | 0 |
| 402 | 4 (fa) | `fa:infer:framework.css.templates.length>0` | 0xf01a2b3c4d5e6f4d | 10 | 1 | 0 |
| 403 | 4 (fa) | `fa:infer:framework.tailwind.classes.any.known=true` | 0xa11a2b3c4d5e6f5e | 10 | 1 | 0 |

`postings`:

| namespace_id | feature_id | record_id | count |
| :---- | :---- | :---- | :---- |
| 1 (cu) | 101 | 201 | 1 |
| 1 (cu) | 101 | 202 | 1 |
| 1 (cu) | 102 | 201 | 1 |
| 1 (cu) | 102 | 202 | 1 |
| 1 (cu) | 103 | 201 | 1 |
| 1 (cu) | 103 | 202 | 1 |
| 1 (cu) | 104 | 201 | 1 |
| 1 (cu) | 104 | 202 | 1 |
| 2 (uu) | 201 | 301 | 1 |
| 2 (uu) | 201 | 302 | 1 |
| 2 (uu) | 202 | 301 | 3 |
| 2 (uu) | 202 | 302 | 7 |
| 2 (uu) | 203 | 301 | 3 |
| 2 (uu) | 203 | 302 | 7 |
| 2 (uu) | 204 | 301 | 7 |
| 2 (uu) | 205 | 302 | 1 |
| 2 (uu) | 206 | 301 | 1 |
| 2 (uu) | 206 | 302 | 1 |
| 3 (eu) | 301 | 401 | 1 |
| 3 (eu) | 301 | 402 | 1 |
| 3 (eu) | 302 | 402 | 1 |
| 4 (fa) | 401 | 211 | 1 |
| 4 (fa) | 401 | 212 | 1 |
| 4 (fa) | 402 | 211 | 1 |
| 4 (fa) | 403 | 212 | 1 |

### **L3 — match: `match_cache`**

| namespace_id | l3_match_hash | record_a | record_b | form_hash_a | form_hash_b | match_blob — `правило значение x {a:строка:кол–кол, b:…}`, одно наблюдение на элемент, формат один для cu, uu, eu, fa |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 1 (cu) | 0xb1c2d3e4f5a60718 | 201 | 202 | 0x7f1a2b3c4d5e6f70 | 0x7f1a2b3c4d5e6f71 | `26 match: css_numeric padding 0.777778 {a:5:2–15, b:46:15–23}, css_keyword display:flex 1.0 {a:17:11–15, b:52:20–24}, …` |
| 2 (uu) | 0xc2d3e4f5a6071829 | 301 | 302 | 0x7f1a2b3c4d5e6f72 | 0x7f1a2b3c4d5e6f73 | `114 obs: RETURN match 1.0 {a:84–84, b:138–144}, Math.pow match 1.0 {a:72:31–39, b:89:31–39}, …` |
| 3 (eu) | 0xd3e4f5a60718293a | 401 | 402 | 0x7f1a2b3c4d5e6f74 | 0x7f1a2b3c4d5e6f75 | `member abs match 1.0 {a:154:1–4, b:213:1–4}, member rel match 1.0 {a:155:1–4, b:209:1–4}, member objectsFor match 1.0 {a:173:1–11, b:237:1–11}, …` |

### **L4 — решение: `verdicts_cache` + `layer_versions` + `run_meta`**

`verdicts_cache`:

| namespace_id | l4_policy_hash | record_a | record_b | score | tier | group_id | meta_blob |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 1 (cu) | 0xe4f5a6071829304b | 201 | 202 | 0.600738 | 1 | NULL | `{ verdict: Duplicate, categories: { styles: 0.687953, framework: 0.444444, structure: 0.691358, a11y: 0.530303, behavior: 0.555556 } }` |
| 2 (uu) | 0xf5a6071829304b5c | 301 | 302 | 0.812500 | 1 | NULL | `{ verdict: Duplicate, categories: { signature: 1.0, ast: 0.98, structure: 1.0, control-flow: 1.0 } }` |
| 3 (eu) | 0xa6071829304b5c6d | 401 | 402 | — | — | NULL | `{ verdict: … }` |

`layer_versions`:

| namespace_id | l2_index_hash | l3_match_hash | l4_policy_hash | df_epoch |
| :---- | :---- | :---- | :---- | :---- |
| 1 (cu) | 0x1f2e3d4c5b6a7980 | 0xb1c2d3e4f5a60718 | 0xe4f5a6071829304b | 1 |
| 2 (uu) | 0x2f2e3d4c5b6a7981 | 0xc2d3e4f5a6071829 | 0xf5a6071829304b5c | 1 |
| 3 (eu) | 0x3f2e3d4c5b6a7982 | 0xd3e4f5a60718293a | 0xa6071829304b5c6d | 1 |
| 4 (fa) | 0x4f2e3d4c5b6a7983 | 0x5b6a79801f2e3d4c | 0x6b6a79801f2e3d4d | 1 |

`run_meta`:

| key | value |
| :---- | :---- |
| `l1_norm_hash` | `10685694427722175648` — один на все четыре продукта |
| `csr_generation_hash` | `0x7c9e1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7` |


## **1\. Разбор ошибок прежней архитектуры, границы доменов и Saga-контракт**

### **1.1. Системные дефекты Архитектура\_Поиска\_Дубликатов\_И\_FA и принятые замены**

Предыдущая спецификация нарушала инверсию зависимостей на всех трёх уровнях: базовый ESLint-плагин знал обо всех четырёх потребителях поимённо, stateless-библиотека владела схемой базы данных, а FA выносился в параллельную несовместимую архитектуру со своими индексами и папками6.

| Дефект в Архитектура\_Поиска\_Дубликатов\_И\_FA | Архитектурная проблема | Решение в целевой архитектуре |
| :---- | :---- | :---- |
| В eslint-plugin/rule/types.ts зашиты id: 'eu' \| 'uu' \| 'cu' \| 'fa', ruleBit: 1 \| 2 \| 4 \| 8 и yamlHash?: string6 | Ядро жёстко привязано к 4 продуктам; добавление нового правила ломает битовые маски и схему плагина | Доменно-слепой SagaRulePlugin: строковый namespace, динамический namespace\_id в таблице namespaces, хеши слоёв: L1 (нормализация) — общий, L2–L4 — на namespace |
| Обязательные доменные поля в базовом конфиге плагина (aliases, tsconfig, concurrency, memory, overviewPath)6 | Нарушение стандартного контракта ESLint-плагина; навязывание TS/отчётной конфигурации любому правилу | Конфигурация строго в рамках ESLint v9 (files, ignores, meta.schema, meta.defaultOptions, context.settings)2; все доменные опции принадлежат продуктам |
| Репозиторий SQLite (utils/index/persist.ts) с таблицами пар, записей и ссылок внутри @md-code/utils6 | Превращает pure-утилиты в stateful-хранилище, связанное с драйвером БД и предметной областью | @md-code/utils строго stateless (0 схем БД, 0 I/O-репозиториев); схема и персистенция перенесены в @md-code/eslint-plugin/storage/ |
| Нормализаторы CSS/HTML/AST заперты внутри cu/normalizer/ и uu/normalizer/6 | Дублирование парсеров между CU и FA; невозможность переиспользовать конвертеры во внешних проектах | Двусторонние чистые нормализаторы и денормализаторы вынесены в @md-code/utils/normalize/ |
| Отдельный контур FA (code-entities/, usage/, checks/, FactCSR, SymbolRefsCSR, 274 файла с 9 отклонениями)6 | Сопровождение двух движков и трёх CSR в памяти; расхождение контрактов | Единый каркас из 6 стадий (normalize, index, filter, matcher, decision-maker, report) \+ config во всех 4 продуктах; YAML компилируется в те же примитивы |
| Сущности Fact, таблица и генератор пар прежней архитектуры, рудимент island_id6 | Избыточные таблицы, лишний forward-индекс FactCSR, мёртвые метаданные графа | Полный отказ от Fact и island; единые сущности file, record (доменно entity), blob, posting, edge, match, verdict |
| Неизбирательное применение фильтров (например, same-import ко всей сущности CU)6 | Либо ломает сравнение композиций в framework, либо засоряет индекс дублированным DOM/CSS9 | Категориальные фильтры (appliesToCategories): same-import очищает DOM/CSS импортированного компонента до индекса, сохраняя его для framework |

### **1.2. Границы трёх уровней пакетов и единая раскладка папок**

Зависимости направлены строго сверху вниз: продукты (cu, eu, uu, fa) зависят от @md-code/eslint-plugin и @md-code/utils; @md-code/eslint-plugin зависит только от @md-code/utils; обратных и горизонтальных импортов между продуктами не существует6.

Три уровня. Стрелка «вниз» — «зависит от»; вверх и горизонтально — запрещено.

| Уровень | Что там | Почему на своём месте |
| :---- | :---- | :---- |
| **3 — продукты** | CU, EU, UU, FA: каждый — `config` + шесть стадий; у FA ещё компилятор YAML | знает только свой предмет (компоненты, сущности, функции, правила) и ничего о хранении |
| **2 — плагин** | `rule/` (Saga-оркестратор), `paths/` (канонизация путей), `runner/` (IndexRunner и пул воркеров — единственный владелец `ts-morph`), `storage/` (схема и снимок), `report/` | доменно-слепой: хранит, парсит, ведёт продукты — но не знает, что в них |
| **1 — utils** | `normalize/`, `evidence/`, `csr/`, `graph/`, `hash/`, `algos/` | stateless-функции без БД и без доменных имён: их можно взять в любой проект |

Почему продукты не зависят друг от друга: им нечего друг у друга спросить — различия между ними выражаются параметрами, а не обменом. Поэтому один и тот же механизм (запись, индекс, `matches()`, хеши слоёв) живёт на уровнях 1–2 и **переиспользуется** всеми продуктами, а не копируется в каждый.

```mermaid
flowchart TB
    subgraph L3["Уровень 3: Четыре продукта на едином каркасе"]
        CU["@md-code/component-uniqueness (CU)\nconfig + 6 стадий"]
        EU["@md-code/entities-uniqueness (EU)\nconfig + 6 стадий"]
        UU["@md-code/utils-uniqueness (UU)\nconfig + 6 стадий"]
        FA["@md-code/follow-architecture (FA)\nconfig(+YAML compiler) + 6 стадий"]
    end

    subgraph L2["Уровень 2: @md-code/eslint-plugin (доменно-слепое ядро)"]
        EP_RULE["rule/ (ESLint v9 meta/configs/rules + Saga Orchestrator)"]
        EP_PATHS["paths/ (Win/Linux/macOS канонизация путей и алиасов)"]
        EP_RUNNER["runner/ (однопроходный IndexRunner + 2-фазный пул)"]
        EP_STORE["storage/ (владелец схемы SQLite WAL + index.csr.bin)"]
        EP_OUT["error-handler.ts + report/{cli,html}"]
    end

    subgraph L1["Уровень 1: @md-code/utils (100% stateless, без БД)"]
        U_NORM["normalize/ (Tailwind<->CSS, Styled<->CSS, SCSS<->CSS, React/Vue/Angular<->HTML, TS<->IR)"]
        U_EVID["evidence/ (combine, weigh, runs, mass, scoring v2)"]
        U_CSR["csr/ (PostingCSR, EdgeCSR, BitSet, PrefixJoin, msgpack+zstd)"]
        U_CORE["graph/ + hash/ + algos/ + fs/ + text/ + collection/ + chain/"]
    end

    CU --> L2
    EU --> L2
    UU --> L2
    FA --> L2
    CU --> L1
    EU --> L1
    UU --> L1
    FA --> L1
    L2 --> L1
```

Структура директорий всех трёх уровней строго симметрична; внутри папок normalize/, filter/ и matcher/ продуктов запрещены barrel-файлы index.ts, чтобы исключить скрытую загрузку и циклические зависимости7.

| Уровень и пакет | Папки / модули | Строгая зона ответственности |
| :---- | :---- | :---- |
| **Уровень 1: @md-code/utils** | normalize/css/{tailwind,styled,scss,canonical}-css.ts | Двусторонние stateless-функции Tailwind \<-\> CSS, Styled-Components \<-\> CSS, SCSS \<-\> CSS, канонизация единиц (1em \-\> 16px), цветов, грамматика css-tree10 |
| **Уровень 1: @md-code/utils** | normalize/markup/{react,vue,angular}-html.ts | Двусторонние stateless-функции React/Vue/Angular \<-\> CanonicalHtmlTree13 |
| **Уровень 1: @md-code/utils** | normalize/ast/ts-canonical-ir.ts | Двусторонняя канонизация TS-функций (if/else, switch(true), тернарники, SSA-инлайнинг) \<-\> CanonicalFunctionIR. Здесь же — нормализатор сущности (класс, интерфейс, тип, объектный литерал \<-\> CanonicalEntityShape): он общий для всех, кто читает сущность (EU, FA), и лежит в utils, а не в продукте |
| Уровень 1: @md-code/utils | evidence/{combine,weigh,runs,mass,scoring/\*}.ts; normalize/{ast,markup,css}/ — кодеки и таблицы близости своего вида исходника | Неизменяемый движок оценки (SCORING\_VERSION \= 3, без состояния «partial») без дефолтов и доменных имён1 |
| **Уровень 1: @md-code/utils** | csr/{posting-csr,edge-csr,bitset,prefix-join,blob-codec}.ts | Сборка, бинарная сериализация/десериализация TypedArray CSR, побитовые операции BitSet, Epoch-Pinned DF-Rank, msgpackr \+ zstd |
| **Уровень 1: @md-code/utils** | graph/, hash/, algos/, fs/, text/, collection/, chain/ | Топосорт, Tarjan SCC, нарезка батчей, canonicalJson, blake2b64, hashConfigLayer, Union-Find, LCS, POSIX-пути, Atomics.wait |
| **Уровень 2: @md-code/eslint-plugin** | index.ts, rule/{types,create-saga-rule,session}.ts | Стандартный экспорт ESLint v9 { meta, configs, rules }, потоковый Saga-координатор без единого доменного поля3 |
| **Уровень 2: @md-code/eslint-plugin** | paths/{canonical-paths,tsconfig-loader}.ts | Кроссплатформенная канонизация путей и алиасов (Win/Linux/macOS) до любых чтений ФС14 |
| **Уровень 2: @md-code/eslint-plugin** | runner/{index-runner,worker-pool,normalize-worker,match-worker}.ts | Единственный владелец ts-morph Project и 2-фазного пула воркеров (2w тяжёлые \-\> 4w лёгкие)6 |
| **Уровень 2: @md-code/eslint-plugin** | storage/{schema.sql,sqlite-store,csr-snapshot}.ts | Владелец DDL-схемы SQLite WAL (node\_modules/.cache/md-code/index.sqlite) и бинарного снимка index.csr.bin |
| **Уровень 2: @md-code/eslint-plugin** | error-handler.ts, report/{cli,html}.ts | Перехват и классификация сбоев Saga, проверка WAL quick\_check, единый CLI (context.report) и атомарный HTML-вывод |
| **Уровень 3: \<product\> (cu, eu, uu, fa)** | config/{schema,layers,framework}.ts (+ yaml-compiler.ts в FA) | JSON Schema Draft-04 для ESLint meta.schema, дефолты, расчёт продуктовых хешей L2..L4 (L1 — общая, одна на всех), выбор единого резолвера фреймворка |
| **Уровень 3: \<product\> (cu, eu, uu, fa)** | normalize/\*.ts (без index.ts) | Проекция готовой нормальной формы под вопрос продукта: Поток 1 (stream1Form) и ключи Потока 2 (stream2Postings). Общее — нормальную форму и отношения — тап не строит: их один раз считает кодек на **L1 (нормализация)** (§2.3, §2.6) |
| **Уровень 3: \<product\> (cu, eu, uu, fa)** | index/spec.ts | Декларация ключей PostingCSR/EdgeCSR (статическая в CU/EU/UU; динамически сгенерированная из YAML в FA) |
| **Уровень 3: \<product\> (cu, eu, uu, fa)** | filter/\*.ts (без index.ts) | Один файл на причину, явная область категорий (appliesToCategories); в FA — битовые гейты ignore/where/when |
| **Уровень 3: \<product\> (cu, eu, uu, fa)** | matcher/\*.ts (без index.ts) | Чистые сравнения без весов/порогов, возвращающие match пары (CU/EU/UU) или скомпилированный эвалуатор правил и матрицы actions (FA) |
| **Уровень 3: \<product\> (cu, eu, uu, fa)** | decision-maker/decide.ts, report/{format.ts,page.tsx} | В CU/EU/UU — вызов @md-code/utils/evidence \+ Union-Find; в FA — dedupeBy, severity и группировка; тексты и React-страница для report/html |

#### Словари и нормализаторы: откуда берутся имена видов, где что лежит

Ни одного имени вида узла, тега или токента в коде продуктов нет — ни в коде, ни в списке. `FunctionDeclaration`, `ArrowFunction`, `FunctionExpression`, `ClassDeclaration`, `VariableDeclaration` в `architecture.yaml` — это имена из словаря парсера. У архитектуры четыре словаря, и все чужие:

| Словарь | Чей | Что им называем | Кто читает парсер |
| :---- | :---- | :---- | :---- |
| Виды узлов TypeScript | `ts.SyntaxKind` (ts-morph) | вид узла: `kind.own.is`, `parent.is`, `ancestors[].is`, `descendants[].is`, `kindCode` | IndexRunner — единственный владелец ts-morph (§2.3) |
| Грамматика CSS | css-tree | имя свойства (`prop`) и вид значения (`kind`: `dimension`, `hash`, `number`, `percentage`, `keyword`) | ридер стилей |
| Токены Tailwind | словарь Tailwind | токен и известность (`raw`, `known`) | ридер class-атрибута |
| Теги HTML | имена тегов HTML | `jsx[].tag`, узлы `CanonicalHtmlTree` | ридер компонентов |

**Имя не переводится и не запоминается.** Парсер отдаёт имя строкой — у TypeScript это `getKindName()` узла, у CSS — имя свойства из грамматики, — и запись хранит эту строку один в один: `"is": "FunctionDeclaration"`. Никакой таблицы «вид → слово» не существует; `kindCode` в `records` — числовой код того же словаря (`ts.SyntaxKind`), он нужен только описателю записи.

**Как YAML спрашивает имя.** Тем же способом, каким спрашивает любое другое поле, — через `matches()` (§4.0). Запрос `kind.descendants.none { is: { in: [FunctionDeclaration, ArrowFunction, …] } }` читается так: взять `kind.descendants[].is` у записи и сравнить строго с каждым именем списка. Компилятор (§4.2) делает по одному ключу на имя: `fa:infer:kind.descendants.any.is=FunctionDeclaration`, …, и эти ключи отвечают маской; остаток (`none`) — та же `matches()` по записи. Новое имя в YAML — новый ключ при следующем прогоне; код не правится.

**Где лежит нормализация.** Два уровня, и делятся они по вопросу «кто знает продукт»:

| Что нормализуется | Словарь слоя 1 | Нормализатор (слой 2) | Где лежит | Кто читает результат |
| :---- | :---- | :---- | :---- | :---- |
| Вид узла TypeScript | `ts.SyntaxKind` | **нет**: имя читается как есть, канонизации не подлежит | — | FA, EU |
| Тело функции | имена переменных, виды узлов | `ts-canonical-ir.ts` → `CanonicalFunctionIR` | `@md-code/utils/normalize/ast/` — общий | UU, FA |
| Сущность: класс, интерфейс, тип, объектный литерал | имена членов, `extends` / `implements` | нормализатор сущности → `CanonicalEntityShape` | `@md-code/utils/normalize/ast/` — общий | EU, FA |
| **Отношения куска** | синтаксис отношения: `import`, `extends`, `f()`, `<X />`, `=` | считает тот же кодек, что и форму куска: отношение — часть нормальной формы (§4.3 «Отношения») | `@md-code/utils/normalize/` — общее, без префикса продукта | CU, UU, EU, FA, L0b — каждое своё |
| Значение в CSS | сырой текст, диалект | `canonical-css.ts` → `CanonicalCssDecl` | `@md-code/utils/normalize/css/` — общий | CU, FA |
| Токен класса, styled-блок | `raw`, текст шаблона | `tailwind-css.ts`, `styled-css.ts` → CSS-декларации | `@md-code/utils/normalize/css/` — общий | CU, FA |
| Разметка React | тег, атрибуты | `react-html.ts` → `CanonicalHtmlTree`; таблица близости тегов — рядом, в той же поддиректории | `@md-code/utils/normalize/markup/` — общий | CU, FA |

**Таблицы близости — в нормализации, каждая у своего вида исходника** (не в одном месте): виды узлов TypeScript — в `normalize/ast/`, теги разметки — в `normalize/markup/`, значения стилей — в `normalize/css/`. Продукт их читает и не содержит ни одной копии.

Правило деления: **общее — в `utils/normalize/`, продуктовое — в `normalize/` продукта.** В `utils/normalize/` лежит то, что не знает ни одного продукта и берётся в любой проект: приведение функции, сущности, значения, токена и разметки к нормальной форме — **и отношения каждого куска**, — а также **таблицы близости** (какие два вида близки и насколько): каждая у своего вида исходника, в своей поддиректории — виды узлов TypeScript в `normalize/ast/`, теги разметки в `normalize/markup/`, значения стилей в `normalize/css/`; не в одном месте. В продукте — только то, что знает его вопрос: у FA — поля записи под YAML (`framework.*`, `location`, `imports`); у CU — дерево и декларации под матчеры. Ни один нормализатор не держит списка видов узлов: он берёт имя у парсера и приводится к форме по правилу двух ступеней (§2.5), а не по перечню.

**Общее не имеет префикса и строится один раз.** Нормальная форма куска и его отношения — общие: у них нет префикса продукта, они считаются **один раз на файл** кодеком на **L1 (нормализация)** и лежат в общем хранилище — рёбра в таблице `edges` без `namespace_id` (§2.1). Продукты их не строят и не копируют: они **потребляют** готовое на своих слоях L1–L4 — CU читает отношения для фильтра `same-import`, EU — для `inheritance`, UU — для `shared-usages` и `kind.chain`, FA — для матрицы `actions`. У чего появляется префикс (`cu:`, `uu:`, `eu:`, `fa:`) — только у продуктовых ключей Потока 2, потому что ключ — это вопрос продукта.

Тап продукта (`normalize/*.ts` продукта) — не нормализатор. Он берёт готовую нормальную форму и **проецирует** её под вопрос продукта (§2.3, §2.6); слоя 2 в нём нет, отношений он не считает.

Чтобы подтвердить переиспользуемость @md-code/utils/normalize/ за пределами ESLint-плагина, все конвертеры реализуют симметричный двусторонний интерфейс BidirectionalCodec\<TSource, TCanonical\>:

```ts
// packages/utils/normalize/types.ts (100% stateless, 0 зависимостей от ESLint/БД)
export interface NormalizeResult<TCanonical, TMeta = Record<string, unknown>> {
  readonly canonical: TCanonical;
  readonly diagnostics: readonly string[];
  readonly meta: TMeta; // исходные токены/диалект (напр. Tailwind-классы для FA и денормализации)
}

export interface BidirectionalNormalizer<TSource, TCanonical, TOptions = void> {
  readonly dialect: string;
  normalize(input: TSource, options?: TOptions): NormalizeResult<TCanonical>;
  denormalize(canonical: TCanonical, options?: TOptions): TSource;
}

// Экспортируемые чистые пары из @md-code/utils/normalize:
// css:    tailwindCssCodec  (tailwindToCss <-> cssToTailwind, опирается на static parser + tailwindcss v4 compile)
//         styledCssCodec    (styledToCss   <-> cssToStyled,   stylis/postcss-styled-syntax)
//         scssCssCodec      (scssToCss     <-> cssToScss,     postcss-scss)
// markup: reactHtmlCodec    (jsxToCanonicalHtml     <-> canonicalHtmlToJsx)
//         vueHtmlCodec      (vueToCanonicalHtml     <-> canonicalHtmlToVue,     @vue/compiler-dom)
//         angularHtmlCodec  (angularToCanonicalHtml <-> canonicalHtmlToAngular, @angular/compiler)
// ast:    tsFunctionIrCodec (tsFunctionToCanonicalIr <-> canonicalIrToTs)
```

Внешний инструмент (codemod миграции Tailwind в styled-components, визуальный инспектор, генератор тестов) может напрямую скомпоновать styledCssCodec.denormalize(tailwindCssCodec.normalize("p-\[14px\] bg-\[\#fafafa\]").canonical) без установки @md-code/eslint-plugin или SQLite.

### **1.3. Кроссплатформенная канонизация путей и алиасов до любых чтений ФС**

В монорепозиториях, одновременно разрабатываемых на Windows, macOS (нечувствительная к регистру APFS) и Linux (чувствительная к регистру ext4), расхождение представлений путей разрушает кэш и граф между architecture.yaml (использующим алиасы вроде @md-code/styles/themes/tokens/base/colors.ts) и относительными TS-импортами (../../themes/tokens/base/colors)5. Модуль @md-code/eslint-plugin/paths/canonical-paths.ts экспортирует канонизатор, вызываемый **до любого чтения ФС и любых обращений к SQLite**.

Канонический ключ файла удовлетворяет четырём инвариантам: он относителен от реального физического корня репозитория (fs.realpathSync.native(rootDir)), записан в POSIX-формате с прямыми слэшами / без ведущего ./, раскрывает символические ссылки и Windows junctions и сохраняет истинный регистр имени файла на диске (realpathSync.native возвращает физический регистр Windows/macOS, устраняя дублирование Header.tsx и header.tsx)14.

```ts
// packages/eslint-plugin/paths/canonical-paths.ts
import fs from "node:fs";
import path from "node:path";
import { toPosixPath, stripTrailingSlash, matchAliasPrefix } from "@md-code/utils/fs";

export interface AliasEntry {
  readonly prefix: string;     // "@md-code/styles" или "@/*"
  readonly target: string;     // канонический POSIX-ключ: "packages/styles/index.ts"
  readonly isWildcard: boolean;
}

export interface PathCanonicalizer {
  readonly rootRealPosix: string;
  readonly aliases: readonly AliasEntry[];
  toCanonicalKey(inputPath: string): string;
  resolveSpecifier(specifier: string, fromCanonicalFile?: string): string | null;
  toOsPath(canonicalKey: string): string;
}

const normalizeRealPath = (absPath: string): string => {
  try {
    return toPosixPath(fs.realpathSync.native(absPath));
  } catch {
    const dir = path.dirname(absPath);
    const base = path.basename(absPath);
    try {
      return `${toPosixPath(fs.realpathSync.native(dir))}/${base}`;
    } catch {
      return toPosixPath(path.resolve(absPath));
    }
  }
};

export const createPathCanonicalizer = (
  rootDir: string,
  rawAliasMaps: readonly Record<string, string | readonly string[]>[] = [],
): PathCanonicalizer => {
  const rootRealPosix = stripTrailingSlash(normalizeRealPath(path.resolve(rootDir)));
  const rootPrefix = `${rootRealPosix}/`;
  const isWin = process.platform === "win32";

  const toCanonicalKey = (inputPath: string): string => {
    const cleaned = inputPath.replace(/\\/g, "/");
    const abs = path.isAbsolute(cleaned) ? cleaned : path.resolve(rootRealPosix, cleaned);
    const real = normalizeRealPath(abs);
    const cmpReal = isWin ? real.toLowerCase() : real;
    const cmpRoot = isWin ? rootPrefix.toLowerCase() : rootPrefix;
    if (cmpReal.startsWith(cmpRoot)) return real.slice(rootPrefix.length);
    if (cmpReal === (isWin ? rootRealPosix.toLowerCase() : rootRealPosix)) return ".";
    return `__ext__/${real.replace(/^[A-Za-z]:\//, (m) => `${m[0].toLowerCase()}/`)}`;
  };

  const aliases: AliasEntry[] = [];
  for (const map of rawAliasMaps) {
    for (const [rawKey, rawVal] of Object.entries(map)) {
      const targetRaw = Array.isArray(rawVal) ? rawVal[0] : rawVal;
      if (!targetRaw) continue;
      const isWildcard = rawKey.endsWith("/*");
      const prefix = isWildcard ? rawKey.slice(0, -1) : rawKey;
      const targetNorm = targetRaw.endsWith("/*") ? targetRaw.slice(0, -1) : targetRaw;
      aliases.push({ prefix, target: stripTrailingSlash(toCanonicalKey(targetNorm)), isWildcard });
    }
  }
  aliases.sort((a, b) => b.prefix.length - a.prefix.length || a.prefix.localeCompare(b.prefix));

  // Какие расширения и какой index-файл пробовать — НЕ константа. Их знает только
  // конфиг: compilerOptions из tsconfig и дерево nodes из architecture.yaml.
  // Резолв идёт той же функцией, что и алиас, — второго механизма нет.
  const resolveOptions = compilerOptionsOf({ tsconfig, aliases, root, fileName: "" });
  const probeCanonical = (keyToProbe: string): string => toCanonicalKey(
    resolveModule(keyToProbe, resolveOptions),
  );

  const resolveSpecifier = (specifier: string, fromCanonicalFile?: string): string | null => {
    const cleanSpec = specifier.replace(/\\/g, "/");
    if (cleanSpec.startsWith("./") || cleanSpec.startsWith("../")) {
      if (!fromCanonicalFile) return null;
      const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromCanonicalFile), cleanSpec));
      return probeCanonical(joined);
    }
    const matched = matchAliasPrefix(cleanSpec, aliases);
    return matched ? probeCanonical(matched) : null;
  };

  const toOsPath = (canonicalKey: string): string => path.join(rootRealPosix, ...canonicalKey.split("/"));
  return Object.freeze({ rootRealPosix, aliases: Object.freeze(aliases), toCanonicalKey, resolveSpecifier, toOsPath });
};
```

**Запрет: никаких списков в коде.** Это правило часто нарушается агентом, поэтому записано здесь явно.

| Запрещено в коде | Почему | Единственный источник |
| :---- | :---- | :---- |
| список расширений (`[".ts", ".tsx", ".js", …]`) | расширения — свойство проекта: у одного есть `.mts`, у другого нет `allowJs` | `compilerOptions` из `tsconfig` через `compilerOptionsOf` |
| список игноров (`["node_modules", "dist", …]`), glob-маски (`"packages/**/tests/**"`) | что игнорировать — решение проекта, и оно уже названо | дерево `nodes` из `architecture.yaml` и `ignore` / `where` правила |
| какой файл считать index-файлом (`"/index.ts"`, `"/index.tsx"`) | это уже сказано алиасом (`@md-code/styles → packages/styles/index.ts`) и деревом `nodes` (`{ name: index.ts, entity: barrel }`) | `aliases` + `nodes` |
| какие свойства, теги, токены «дискретные» | это грамматика, а не настройка | `css-tree` (`css.grammarValidation`) |
| список видов узлов, тегов, токенов (`[FunctionDeclaration, ArrowFunction, …]`, `[section, div, …]`) | виды уже описаны своим словарём; второй список — вторая правда, которая разойдётся | словарь парсера: `ts.SyntaxKind` (ts-morph), грамматика css-tree, словарь Tailwind, имена тегов HTML (§2.6) |

**Расширения не работают отдельно.** Резолв расширения — та же функция, что резолв алиаса: `utils/fs/imports.ts` (`resolveImports`, `compilerOptionsOf`) и `utils/fs/aliases.ts` (`pathMappingsOf`). Один резолвер, один источник конфигурации. Если для нового проекта нужен `.mts` — он появляется в `tsconfig`, а не в коде.

Поскольку FA передаёт карту aliases из architecture.yaml, а CU/UU/EU опционально передают paths из tsconfig.json через общий канонизатор до начала индексации, адрес @md-code/styles/themes/tokens/base/colors.ts, относительный импорт ../../themes/tokens/base/colors и путь Windows C:\\repo\\packages\\styles\\themes\\tokens\\base\\colors.ts сходятся в один канонический ключ packages/styles/themes/tokens/base/colors.ts и один file\_id в SQLite.

### **1.4. Стандартный плагин ESLint v9 и потоковый контракт Saga**

В соответствии с документацией ESLint v9 Flat Config, плагин экспортирует объект { meta, configs, rules }, область файлов и исключений определяется стандартными свойствами files и ignores в eslint.config.js, опции каждого правила валидируются через обязательную JSON Schema (meta.schema) с рекурсивным слиянием meta.defaultOptions, а общие проектные настройки передаются через context.settings2.

Базовое правило @md-code/eslint-plugin/rule/create-saga-rule.ts реализует паттерн **Saga**: оно не содержит доменной логики, а подключает error\_handler, открывает старый индекс и бинарный index.csr.bin через функции @md-code/utils/csr, запускает однопроходный IndexRunner по грязным файлам, передаёт поток данных и конфиг в шаги каждого активного продукта (CU/UU/EU/FA), а в финале принимает дельты кэша и объект SagaOutput.diagnostics / htmlPayload, атомарно сохраняет обновлённый индекс и выдаёт отчёт в CLI и HTML.

Прогон разбит на шесть шагов. На каждом — кто кому что передаёт и зачем; полная последовательность — сумма шагов.

**Кто участвует.**

| Участник | Кто это | Что приносит |
| :---- | :---- | :---- |
| **ESLint** | хост | запускает правило на первом файле прогона; `--concurrency=off`, чтобы сессия оркестратора не клонировалась |
| **Плагин** (`@md-code/eslint-plugin`) | Saga-оркестратор без доменной логики | открывает кэш, ведёт продукты, фиксирует результат |
| **Хранилище** (`SQLite WAL` + `index.csr.bin`) | кэш между прогонами | записи, индекс, связи, хеши слоёв, готовые match и verdict |
| **IndexRunner** | единственный владелец `ts-morph` | один парсинг на батч, ведёт все тапы через один `SourceFile` |
| **Продукт** (CU / UU / EU / FA) | Saga продукта | свой тап, продуктовые хеши L2–L4, `runSaga` (L1 — общая, одна на всех) |
| **`@md-code/utils`** | stateless-функции и движок оценки | канонизация, хеширование, CSR, `evidence` |

#### Шаг 1. Сеанс открывается — читается прошлый прогон

**Входит:** первый файл прогона. **Выходит:** открытый кэш в памяти. **Почему:** тёплый прогон начинается с загрузки того, что уже посчитано, — поэтому читается одним куском (`~35 мс`), а не построчно.

```mermaid
sequenceDiagram
    autonumber
    participant ESLint as ESLint
    participant Base as Плагин
    participant Store as Хранилище
    ESLint->>Base: create(context) — первый файл прогона
    Base->>Base: errorHandler + PathCanonicalizer(files, ignores)
    Base->>Store: открыть WAL
    Store-->>Base: layer_versions по каждому namespace + общий l1_norm_hash из run_meta
    Store-->>Base: PostingCSR и EdgeCSR из index.csr.bin
```

#### Шаг 2. Продукт описывает себя

**Входит:** опции правила и настройки. **Выходит:** конфигурация продукта, его продуктовые хеши L2–L4 и тап. **Почему:** плагин не знает, что за продукт перед ним; продукт сам приносит тап проекции и продуктовые хеши. **L1 (нормализация) продукт не приносит** — она общая: один кодек, один хеш на прогон, его считает плагин.

```mermaid
sequenceDiagram
    autonumber
    participant Base as Плагин
    participant Prod as Продукт
    participant Utils as utils
    Base->>Prod: compileConfig(options, settings, rootDir)
    Prod->>Utils: hashConfigLayer(namespace, …) для L2, L3, L4
    Utils-->>Prod: NamespaceLayerHashes
    Prod-->>Base: config, layers, normalizerTap, reindexFromStream1
    Base->>Utils: hashNormalizeLayer({ normalizeVersion, framework, capabilities })
    Utils-->>Base: l1Normalize — один на прогон
```

#### Шаг 3. Решается, что пересчитывать

**Входит:** прошлый вектор — общий `l1_norm_hash` из `run_meta` и `layer_versions` по namespace — и текущие хеши файлов. **Выходит:** один из пяти планов — `CACHE_HIT`, `L4_POLICY_ONLY`, `L3_MATCH_AND_POLICY`, `L2_REINDEX_FROM_STREAM1`, `L1_FULL_NORMALIZE`. **Почему:** пересчитывается ровно тот слой, который изменился, и всё, что ниже него. Слои сравниваются до самого глубокого изменившегося, `hasDirtyFiles` — последним (§3.2).

```mermaid
sequenceDiagram
    autonumber
    participant Base as Плагин
    participant Store as Хранилище
    participant Prod as Продукт
    Base->>Store: content_hash файлов — что изменилось на диске
    Base->>Base: общий L1 прогона (hashNormalizeLayer) и L2–L4 каждого namespace
    Base->>Prod: prev и next хеши L2–L4 + общий L1
    Prod-->>Base: план для каждого namespace
    Note over Base,Store: одинаково → CACHE_HIT · самый глубокий изменившийся слой → план
```

#### Шаг 4. Пересчёт — только если он нужен

**Входит:** `dirtyFileIds` — перепарсинг грязных файлов исполняется при любом плане, кроме `CACHE_HIT` («не план, а вход стадии normalize», §3.2), одновременно с тем, что требует сам план. **Выходит:** новые записи в `record_blobs`, ключи в `postings`, отношения в `edges`. **Почему:** один парсинг на батч — запись на продукт; запись сжимается (`msgpackr` + `zstd`), в индекс идут только ключи. Коммит — одной транзакцией и атомарной записью снимка. При `CACHE_HIT` (грязных файлов нет) шаг пропускается.

```mermaid
sequenceDiagram
    autonumber
    participant Base as Плагин
    participant Runner as IndexRunner
    participant Utils as utils
    participant Store as Хранилище
    Base->>Runner: runSinglePassBatch(dirtyFileIds, activeTaps)
    Runner->>Utils: кодек normalize — один раз на файл
    Utils-->>Runner: NormalizedFile — куски и их отношения
    Runner->>Runner: каждый тап проецирует готовую форму
    Runner-->>Base: записи (record_blobs), продуктовые ключи (postings), общие отношения (edges)
    Base->>Store: транзакция + атомарный index.csr.bin
```

#### Шаг 5. Продукт судит — изолированно по каждому namespace

**Входит:** поток `SagaStreamContext` — `postings`, `edges`, `readBlob`, `changedFileIds`. **Выходит:** `SagaOutput` — `matchesDelta`, `verdictsDelta`, `diagnostics`, `htmlPayload`. **Почему:** плагин даёт продукту только поток, а не базу; продукт не знает, как устроено хранилище. Три хода внутри — те же у всех продуктов: маска по индексу → чтение отобранных записей → своё решение.

```mermaid
sequenceDiagram
    autonumber
    participant Base as Плагин
    participant Prod as Продукт
    participant Runner as IndexRunner
    participant Utils as utils
    Base->>Prod: runSaga(stream)
    Prod->>Prod: filter — маски и фильтры
    Prod->>Runner: match — лёгкие воркеры без ts-morph
    Prod->>Utils: decide — evidence + Union-Find (у FA — dedupeBy)
    Prod-->>Base: SagaOutput
```

#### Шаг 6. Результат фиксируется и уходит наружу

**Входит:** `SagaOutput` от каждого продукта. **Выходит:** дельты в кэше и отчёт. **Почему:** в базу пишутся только дельты match и verdict; сам отчёт в базу не пишется. Плагин — единственный пишущий: он закрывает read-only-воркеры, делает checkpoint и проверяет базу.

```mermaid
sequenceDiagram
    autonumber
    participant Base as Плагин
    participant Store as Хранилище
    participant ESLint as ESLint
    Base->>Store: commit дельт + wal_checkpoint(TRUNCATE) + quick_check
    Base->>ESLint: context.report() по файлам
    Base->>ESLint: report/html — атомарно
```

Ниже приведён точный TypeScript-контракт SagaRulePlugin и фабрики createSagaRule — в них полностью отсутствуют ruleBit, eu\|uu\|cu\|fa, yamlHash и обязательные доменные опции.

```ts
// packages/eslint-plugin/rule/types.ts
import type { Rule } from "eslint";
import type { TypeChecker } from "ts-morph";
import type { PostingCsrView, EdgeCsrView } from "@md-code/utils/csr";
import type { Relation } from "@md-code/utils/normalize";

/**
 * Хеши продуктовых слоёв одного namespace — одна строка `layer_versions`.
 * L1 (нормализация) сюда не входит: она общая, одна на все четыре продукта, и лежит в `run_meta`.
 */
export interface NamespaceLayerHashes {
  readonly l2Index: bigint;     // PostingCSR/EdgeCSR key specification + df_epoch
  readonly l3Match: bigint;     // filters + matcher versions + ignoredMembers
  readonly l4Policy: bigint;    // weights/thresholds/evidence or rule/report policies
}

/** Общий слой L1 (нормализация): один хеш на прогон, без namespace. */
export interface SharedLayerHash {
  readonly l1Normalize: bigint; // normalizeVersion + framework + capabilities
}

export interface EmittedRecord {
  readonly localKey: string;
  readonly parentLocalKey: string | null;
  readonly kindCode: number;
  readonly name: string;
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly sizeMetric: number;
  readonly formHash: bigint;
  readonly stream1Form: unknown;
  readonly stream2Postings: ReadonlyArray<{ readonly keyHash: bigint; readonly count: number }>;
  // No edges here: the relations are counted by the level-1 codec once per file and are
  // written to `edges` by the IndexRunner, without a namespace (§2.6 step 2, §4.3 "Who
  // builds": "taps do not see them and do not return them").
}

/**
 * One piece of a file in the finished normal form (§2.3 step 2, layer 2): the form the
 * level-1 codec computed once, before any product sees the file. The tap projects this —
 * it does NOT normalize anything itself (§1.2 "Rule for splitting").
 */
export interface NormalizedPiece {
  /** The piece's local key inside its file. */
  readonly localKey: string;
  /** The parent piece's local key; `null` for a top-level piece. */
  readonly parentLocalKey: string | null;
  /** The layer-1 node-kind code, as the parser's own vocabulary names it. */
  readonly kindCode: number;
  readonly name: string;
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly sizeMetric: number;
  readonly formHash: bigint;
  /** The piece's own canonical form — `CanonicalFunctionIR`, `CanonicalEntityShape`, … */
  readonly canonical: unknown;
}

/**
 * The finished normal form of ONE file (§2.3 step 2): every piece of the file and the
 * relations between pieces, computed by the level-1 codecs ONCE. The relations arrive here
 * already counted by the codec; resolving a target to a file, a package or a global is the
 * plugin's job (§1.3), not the codec's.
 */
export interface NormalizedFile {
  readonly fileKey: string;
  readonly pieces: readonly NormalizedPiece[];
  readonly relations: readonly Relation[];
}

export interface NormalizerTap<TConfig> {
  readonly namespace: string;
  readonly needsTypeChecker: boolean;
  /**
   * Project the FINISHED normal form under the product's question (§1.2: the tap is not a
   * normalizer). It receives `NormalizedFile`, not a raw `SourceFile`: the codec already
   * ran once for the whole file, and the relations are not the tap's business at all.
   */
  readonly extract: (file: NormalizedFile, checker: TypeChecker | null, config: TConfig) => readonly EmittedRecord[];
}

export interface SagaStreamContext<TConfig> {
  readonly namespace: string;
  readonly config: TConfig;
  readonly l1Normalize: bigint;                       // общий L1 прогона, один на всех
  readonly prevLayers: NamespaceLayerHashes | null;   // строка layer_versions этого namespace
  readonly nextLayers: NamespaceLayerHashes;
  readonly changedFileIds: ReadonlySet<number>;
  readonly postings: PostingCsrView;
  readonly edges: EdgeCsrView;
  readonly readBlob: <T>(recordId: number) => T | null;
  readonly readCachedMatches: (recordA: number, recordB: number) => Uint8Array | null;
  readonly runInMatchWorkers: <TIn, TOut>(workerUrl: string, chunks: readonly TIn[], shared: unknown) => readonly TOut[];
}

export interface DiagnosticReportItem {
  readonly fileKey: string;
  readonly line: number;
  readonly column: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly messageId: string;
  readonly data: Record<string, string | number>;
}

export interface SagaOutput {
  readonly matchesDelta?: ReadonlyArray<{
    readonly recordA: number;
    readonly recordB: number;
    readonly formHashA: bigint;
    readonly formHashB: bigint;
    readonly payload: Uint8Array;
  }>;
  readonly verdictsDelta?: ReadonlyArray<{
    readonly recordA: number;
    readonly recordB: number;
    readonly score: number;
    readonly tier: number;
    readonly groupId: number | null;
    readonly metaBlob: Uint8Array;
  }>;
  readonly diagnostics: readonly DiagnosticReportItem[];
  readonly htmlPayload?: unknown;
}

export interface SagaRulePlugin<TOptions, TConfig> {
  readonly namespace: string;
  readonly meta: Rule.RuleMetaData;
  readonly compileConfig: (
    options: readonly TOptions[],
    settings: Readonly<Record<string, unknown>>,
    rootDir: string,
  ) => {
    readonly config: TConfig;
    readonly layers: NamespaceLayerHashes;
    readonly aliasMaps?: readonly Record<string, string | readonly string[]>[];
    readonly normalizerTap: NormalizerTap<TConfig>;
    readonly reindexFromStream1?: (recordId: number, form: unknown, config: TConfig) => readonly { keyHash: bigint; count: number }[];
  };
  readonly runSaga: (stream: SagaStreamContext<TConfig>) => SagaOutput;
  readonly htmlViewModule?: string;
}
```

```ts
// packages/eslint-plugin/rule/create-saga-rule.ts
import type { Rule } from "eslint";
import { withSagaErrorHandler } from "../error-handler";
import { getOrRunSession } from "./session";
import { emitCliDiagnostics } from "../report/cli";
import type { SagaRulePlugin } from "./types";

/** Доменно-слепая фабрика стандартного ESLint v9 правила поверх Saga-сессии */
export const createSagaRule = <TOptions, TConfig>(
  plugin: SagaRulePlugin<TOptions, TConfig>,
): Rule.RuleModule => ({
  meta: plugin.meta,
  create(context) {
    return {
      Program(programNode) {
        withSagaErrorHandler(plugin.namespace, context, () => {
          const session = getOrRunSession(context, plugin);
          const fileKey = session.canonicalizer.toCanonicalKey(context.filename);
          const items = session.diagnosticsByNamespace.get(plugin.namespace)?.get(fileKey);
          if (items && items.length > 0) {
            emitCliDiagnostics(context, programNode, items);
          }
        });
      },
    };
  },
});

// Стандартная точка входа ESLint v9 плагина (packages/eslint-plugin/index.ts):
// export const createEslintPlugin = (meta: { name: string; version: string }, rules: Record<string, Rule.RuleModule>) => ({
//   meta,
//   rules,
//   configs: { recommended: { plugins: { [meta.name]: { meta, rules } }, rules: ... } },
// });
```

### **1.5. Смысл рудимента island и выигрыш от полного отказа от него**

В прежней модели поле island\_id кодировало слабосвязную компоненту графа импортов6. Первоначально эта абстракция вводилась для двух целей: ограничить потребление памяти ts-morph Project (парсить монорепозиторий отдельными «островами» по \~500 файлов вместо загрузки всех 30 000 файлов разом) и локализовать поиск дубликатов с инвалидацией в границах одного острова.

На практике в монорепозиториях island создаёт три критических дефекта. Во-первых, общие пакеты (@md-code/utils, @md-code/styles, @md-code/components) связывают почти весь репозиторий в одну гигантскую компоненту, а при искусственной нарезке на 60 пересекающихся графов по 500 файлов около 150 общих хаб-файлов перепарсиваются до 40 раз — это 5 850 лишних AST-разборов и ориентировочно \~70 секунд потерь на холодном прогоне6. Во-вторых, самые ценные дубликаты возникают между независимыми приложениями и пакетами, которые друг друга не импортируют: изоляция по островам слепит поиск дубликатов, а перевод island\_id в «пассивные метаданные»6 оставляет накладные расходы на вычисление компонент и хранение колонки без всякой пользы. В-третьих, инвалидация целого 500-файлового острова при изменении экспорта в 20–100 раз грубее, чем точечный обход обратных рёбер EdgeCSR (типично 5–25 прямых импортёров и barrel-реэкспортёров)6.

Отказ от island в пользу тройки **непересекающихся топологических батчей по 200 файлов с .d.ts\-стабами**, **единого глобального PostingCSR** и **обратной инвалидации по EdgeCSR** устраняет все повторные разборы хаб-файлов, обеспечивает 100% полноту межпакетного поиска, сжимает радиус перепарсинга до 5–25 файлов и очищает схему БД и RAM-кэш от лишних структур6.

### **1.6. Единый резолвер фреймворка в CU и FA: ключи L2 одни на все фреймворки**

Активный фреймворк ("react" \| "vue" \| "angular") передаётся один раз в конфигурации продукта и выбирает единственный адаптер разметки из @md-code/utils/normalize/markup/13. **Ключи L2 продукт объявляет свои** (`index/spec.ts`, §1.2; у FA — из `architecture.yaml`), но **от фреймворка они не зависят**: раздельных таблиц и раздельных ключей вида react\_postings или vue\_postings нет. JSX-разметка (\<section className="..."\>), шаблон Vue (\<section :class="..."\>) и шаблон Angular (\<section \[class\]="..."\>) проецируются в единое дерево CanonicalDomNode и единые ключи cu:dom:tag:section; пользовательские компоненты (\<Badge /\>, \<app-badge\>) резолвятся через PathCanonicalizer к единому каноническому символу packages/components/atoms/Badge/index.tsx\#Badge в cu:fw:comp:\* и EdgeCSR; события и привязки (onClick={toggle}, @click="toggle", (click)="toggle()", \[(ngModel)\]="val") сводятся к единому CanonicalBinding9. Аналогично в FA все фреймворковые, стилевые и тестовые ридеры пишут в единое пространство framework.\*, благодаря чему правила architecture.yaml вообще не упоминают конкретный фреймворк или диалект стилей5.

## **2\. Единые индексы, редукция до 2 CSR, однопроходный IndexRunner и разделение font-size: ANY vs 16px**

### **2.1. Единая доменно-слепая SQLite БД и бинарный компаньон index.csr.bin**

Все четыре продукта разделяют одну директорию кэша \<root\>/node\_modules/.cache/md-code/, содержащую два общих файла под управлением @md-code/eslint-plugin/storage/: авторитетную БД index.sqlite (\~472 МБ на диске по инженерной модели на 30 000 файлов после удаления прежних таблиц генерации пар и island_id) и выровненный бинарный снимок index.csr.bin (\~56.4 МБ, включающий 54.62 МБ основных массивов PostingCSR \+ EdgeCSR и 1.81 МБ метаданных dfRanks/stopFlags, итого \~528.4 МБ на диске)4.

Вынос бинарного снимка index.csr.bin с 64-байтным заголовком (csr\_generation\_hash) даёт критический выигрыш на старте тёплых прогонов: в инженерной модели последовательное чтение \~55 МБ с NVMe и zero-copy проекция буфера в TypedArray занимают \~35 мс против \~1 800 мс построчной вычитки 6.49 млн строк из SQLite (ускорение \~51×)4. При расхождении csr\_generation\_hash между заголовком файла и таблицей run\_meta SQLite снимок автоматически и атомарно (.tmp \+ rename) пересобирается из SQLite4.

В качестве синхронного SQLite-драйвера на Node.js 24+/26+ целесообразно использовать встроенный node:sqlite (DatabaseSync, без нативной C++ сборки и с поддержкой WAL; по локальному бенчмарку в репозитории ai-mcp-ticket на 20 тыс. транзакционных вставок и 2 тыс. запросов он показал 23 мс / 33 мс против 48 мс / 57 мс у better-sqlite3, хотя независимого сравнения на корпусе 30 000 файлов в материалах нет) с прозрачным fallback на better-sqlite3 для сред на Node 2216. Обязательные PRAGMA для 2–3 ГБ контейнеров CI/CD: journal\_mode \= WAL, synchronous \= NORMAL, busy\_timeout \= 5000, temp\_store \= MEMORY, cache\_size \= \-64000 (writer) / \-32000 (readonly-воркеры), mmap\_size \= 67108864 (64 МБ при бюджете \> 2 ГБ и 0 при ≤ 2 ГБ)6.

**Структуры хранения — весь список в одной таблице.** Всё, что создаёт архитектура, перечислено здесь: одиннадцать таблиц в `index.sqlite` и два TypedArray-представления в `index.csr.bin`. Других структур нет; разборы (`fa-workflow.md`, `uu-workflow.md`) показывают эти же структуры на своих записях — поле в поле.

**Нормальной формы в этом списке нет:** она не хранится — её считает кодек на **L1 (нормализация)** один раз на файл и отдаёт на проекцию (§2.6). В `record_blobs` — проекции продуктов (`stream1Form`), в `postings` — ключи (`stream2Postings`), в `edges` — отношения, один раз на кусок, без `namespace_id`.

`index.sqlite` — одиннадцать таблиц:

| # | Таблица | Группа | Ключ | Колонки | Что в ней |
| :---- | :---- | :---- | :---- | :---- | :---- |
| 1 | `run_meta` | служебная | `key` | `value` | `csr_generation_hash`, `l1_norm_hash` — **общий хеш L1** (один на все четыре продукта) и прочие метки прогона |
| 2 | `namespaces` | A. Справочники | `namespace_id` | `name` | продукты: `cu`, `uu`, `eu`, `fa` |
| 3 | `layer_versions` | A. Справочники | `namespace_id` | `l2_index_hash`, `l3_match_hash`, `l4_policy_hash`, `df_epoch` | три продуктовых хеша слоёв на namespace; **L1 — общий, его хеш один и лежит в `run_meta`** |
| 4 | `files` | A. Справочники | `file_id` | `canonical_key`, `mtime_ms`, `size_bytes`, `content_hash`, `exported_api_hash`, `dts_stub` | хеши файлов — «изменилось ли» |
| 5 | `records` | B. Поток 1 | `record_id` | `namespace_id`, `file_id`, `parent_record_id`, `local_key`, `kind_code`, `name`, `line_start`, `line_end`, `size_metric`, `form_hash` | описатель записи |
| 6 | `record_blobs` | B. Поток 1 | `record_id` | `form_hash`, `form_blob` | проекция нормальной формы для одного продукта (`msgpackr` + `zstd`), один к одному с `records` |
| 7 | `posting_dict` | C. Поток 2 | `feature_id` | `namespace_id`, `key_hash`, `df_rank`, `df_count`, `is_stop` | словарь ключей |
| 8 | `postings` | C. Поток 2 | `namespace_id`, `feature_id`, `record_id` | `count` | у какой записи какой ключ и сколько раз |
| 9 | `edges` | C. Поток 2 | `src_file_id`, `src_record_id`, `target_symbol`, `edge_kind`, `subkind` | `dst_file_id` (NULL — цель вне репозитория), `flags` | отношения между кусками — **общие, без `namespace_id`**: одно ребро на все четыре продукта; `edge_kind` — одно из восьми, `subkind` — подвид (§4.3) |
| 10 | `match_cache` | D. Результаты | `namespace_id`, `l3_match_hash`, `record_a`, `record_b` | `form_hash_a`, `form_hash_b`, `match_blob` | match пары под хешем слоя L3 |
| 11 | `verdicts_cache` | D. Результаты | `namespace_id`, `l4_policy_hash`, `record_a`, `record_b` | `score`, `tier`, `group_id`, `meta_blob` | verdict пары под хешем слоя L4 |

`index.csr.bin` — два TypedArray-представления (снимок таблиц 7–9, один `ArrayBuffer`, без копирования):

| Представление | Поле | Тип | Длина | Откуда |
| :---- | :---- | :---- | :---- | :---- |
| `PostingCsrView` | `keyHashes` | `BigUint64Array` | `featureCount` | `posting_dict.key_hash`, отсортирован для бинпоиска |
| | `offsets` | `Uint32Array` | `featureCount + 1` | границы среза `[offsets[i], offsets[i+1])` |
| | `recordIds` | `Uint32Array` | `postingCount` | `postings.record_id`, 4 байта |
| | `counts` | `Uint16Array` | `postingCount` | `postings.count`, 2 байта |
| | `dfRanks` | `Uint32Array` | `featureCount` | `posting_dict.df_rank` |
| | `stopFlags` | `Uint8Array` | `featureCount` | `posting_dict.is_stop` |
| `EdgeCsrView` | `fwdOffsets` | `Uint32Array` | `nodeCount + 1` | прямые рёбра: границы |
| | `dstNodeIds` | `Uint32Array` | `edgeCount` | `edges.dst_file_id` |
| | `edgeMeta` | `Uint32Array` | `edgeCount` | `edge_kind`, `subkind`, `flags` — в одном слове; `namespace_id` здесь нет — ребро общее |
| | `labelIds` | `Uint32Array` | `edgeCount` | индекс в `labelTable` (`target_symbol`) |
| | `revOffsets` | `Uint32Array` | `nodeCount + 1` | обратные рёбра: границы |
| | `revSrcIds` | `Uint32Array` | `edgeCount` | источник обратного отношения: кто ведёт ребро к этой цели |
| | `revEdgeIdx` | `Uint32Array` | `edgeCount` | ссылка обратно в `edgeMeta` |

Таблицы 1–6 целиком читаются из SQLite построчно; таблицы 7–9 в тёплый прогон читаются **только** как TypedArray из снимка. Ни одного значения записи в TypedArray нет — только хеш ключа и номера записей.

Схема — одиннадцать таблиц. Они делятся на четыре группы по смыслу: **справочники** (кто и какой файл), **Поток 1** (что файл написал), **Поток 2** (ключи и связи), **результаты** (готовые match и verdict). Ниже — каждая группа отдельной картинкой; поля — в DDL выше.

**Как таблицы связаны.** Один родитель — один внешний ключ, без пересечений:

| Родитель | Потомок | Ключ | Что значит |
| :---- | :---- | :---- | :---- |
| `namespaces` | `layer_versions`, `records`, `posting_dict`, `postings`, `match_cache`, `verdicts_cache` | `namespace_id` | каждый составной ключ начинается с namespace — так записи продуктов не пересекаются; **`edges` сюда не входит** — рёбра общие, без `namespace_id` (§4.3) |
| `files` | `records`, `edges` | `file_id` | запись и ребро принадлежат файлу; `records` удаляются вместе с файлом (`ON DELETE CASCADE`) |
| `records` | `record_blobs`, `postings`, `edges` | `record_id` | тело и ключи — у записи продукта; рёбра — у куска, общем для всех записей продуктов этого куска (`record_blobs` — один к одному) |
| `posting_dict` | `postings` | `feature_id` | словарь говорит, что за ключ; `postings` — у какой записи он и сколько раз |

#### Группа A. Справочники — «кто» и «изменилось ли»

**Зачем:** сюда приходят за ответом «что устарело». Ни одной записи тела здесь нет.

| Таблица | Что в ней | Кто читает |
| :---- | :---- | :---- |
| `namespaces` | продукты: `namespace_id` → имя | все остальные таблицы через `namespace_id` |
| `layer_versions` | три продуктовых хеша слоёв на namespace (`l2_index_hash` … `l4_policy_hash`) и `df_epoch`; общий `l1_norm_hash` — в `run_meta` | `planNamespaceInvalidation` (§3.2) — это `prev` |
| `files` | `canonical_key`, `mtime_ms`, `size_bytes`, `content_hash`, `exported_api_hash` | L0a и L0b — сверяют с текущими файлами |

```mermaid
erDiagram
    NAMESPACES ||--o{ LAYER_VERSIONS : "tracks L2..L4"
    NAMESPACES {
        INTEGER namespace_id PK
        TEXT name UK
    }
    LAYER_VERSIONS {
        INTEGER namespace_id PK
        BLOB l2_index_hash
        BLOB l3_match_hash
        BLOB l4_policy_hash
        INTEGER df_epoch
    }
```

```mermaid
erDiagram
    FILES {
        INTEGER file_id PK
        TEXT canonical_key UK
        INTEGER mtime_ms
        INTEGER size_bytes
        BLOB content_hash
        BLOB exported_api_hash
        BLOB dts_stub
    }
```

#### Группа B. Поток 1 — что файл написал

**Зачем:** это проекция одной нормальной формы (§2.6), взятая под вопрос одного продукта. Для одного куска файла здесь лежат четыре строки — по одной на продукт, каждая под своим `namespace_id`; посчитаны они из одной формы, поэтому ни одно значение не считалось дважды. `records` — описатель (чей, где, какой `form_hash`); `record_blobs` — сама проекция, сжатая `msgpackr` + `zstd`. Делятся на две таблицы, чтобы описатель читать построчно, а тело — только когда его назвала маска (`readBlob`).

| Таблица | Что в ней |
| :---- | :---- |
| `records` | `namespace_id`, `file_id`, `parent_record_id`, `local_key`, `kind_code`, `name`, `line_start`, `line_end`, `size_metric`, `form_hash`; `UNIQUE(namespace_id, file_id, local_key)` |
| `record_blobs` | `record_id`, `form_hash`, `form_blob` — одна строка на запись |

```mermaid
erDiagram
    FILES ||--o{ RECORDS : "declares"
    RECORDS ||--|| RECORD_BLOBS : "one to one"
    RECORDS {
        INTEGER record_id PK
        INTEGER namespace_id FK
        INTEGER file_id FK
        INTEGER parent_record_id
        TEXT local_key
        INTEGER kind_code
        TEXT name
        INTEGER line_start
        INTEGER line_end
        INTEGER size_metric
        BLOB form_hash
    }
    RECORD_BLOBS {
        INTEGER record_id PK
        BLOB form_hash
        BLOB form_blob
    }
```

#### Группа C. Поток 2 — ключи и связи

**Зачем:** это то, по чему ищут, не читая записей. `posting_dict` — словарь ключей (`key_hash`, редкость `df_rank`, `is_stop`); `postings` — у какой записи ключ встречается и сколько раз; `edges` — направленные отношения между кусками: восемь отношений (`import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`; §4.3), одни для TypeScript, CSS и Tailwind; считает их кодек уровня 1 **один раз на кусок**, пишутся они **без `namespace_id`** и читаются всеми четырьмя продуктами. В памяти из них собираются `PostingCSR` и `EdgeCSR`.

| Таблица | Что в ней |
| :---- | :---- |
| `posting_dict` | `feature_id`, `namespace_id`, `key_hash`, `df_rank`, `df_count`, `is_stop`; `UNIQUE(namespace_id, key_hash)` |
| `postings` | `namespace_id`, `feature_id`, `record_id`, `count`; ключ — все четыре, `WITHOUT ROWID` |
| `edges` | `src_file_id`, `src_record_id`, `dst_file_id` (NULL — цель вне репозитория), `target_symbol`, `edge_kind`, `subkind`, `flags`; ключ — `src_file_id`, `src_record_id`, `target_symbol`, `edge_kind`, `subkind`; **без `namespace_id`** — ребро общее |

```mermaid
erDiagram
    POSTING_DICT ||--o{ POSTINGS : "key to records"
    POSTING_DICT {
        INTEGER feature_id PK
        INTEGER namespace_id FK
        BLOB key_hash
        INTEGER df_rank
        INTEGER df_count
        INTEGER is_stop
    }
    POSTINGS {
        INTEGER namespace_id PK
        INTEGER feature_id PK
        INTEGER record_id PK
        INTEGER count
    }
```

```mermaid
erDiagram
    FILES ||--o{ EDGES : "source file, and target file when the target is a project file"
    RECORDS ||--o{ EDGES : "source record — the piece that acts, in any namespace"
    EDGES {
        INTEGER src_file_id PK
        INTEGER src_record_id PK
        INTEGER dst_file_id "NULL — node_modules or global target"
        TEXT target_symbol PK
        INTEGER edge_kind PK
        INTEGER subkind PK
        INTEGER flags
    }
```

**У `EDGES` нет `namespace_id` — и это не пропуск.** Каждая строка этой диаграммы выше несёт `namespace_id`, потому что описывает запись или результат **продукта**. Ребро — не продукт: `PromoBox → Badge` — отношение `call` независимо от того, кто его читает — CU, UU, EU или FA. Поэтому у таблицы один владелец (кодек уровня 1 через IndexRunner) и одна строка на отношение, а не четыре.

#### Группа D. Результаты — чтобы не считать заново

**Зачем:** обе таблицы keyed по хешу слоя. `match_cache` — match пары под конкретным `l3_match_hash`: при смене весов матчеры не вызываются. `verdicts_cache` — verdict под `l4_policy_hash`: при `CACHE_HIT` возвращается сразу.

| Таблица | Что в ней |
| :---- | :---- |
| `match_cache` | `namespace_id`, `l3_match_hash`, `record_a`, `record_b`, `form_hash_a`, `form_hash_b`, `match_blob` |
| `verdicts_cache` | `namespace_id`, `l4_policy_hash`, `record_a`, `record_b`, `score`, `tier`, `group_id`, `meta_blob` |

```mermaid
erDiagram
    NAMESPACES ||--o{ MATCH_CACHE : "per L3 hash"
    NAMESPACES ||--o{ VERDICTS_CACHE : "per L4 hash"
    MATCH_CACHE {
        INTEGER namespace_id PK
        BLOB l3_match_hash PK
        INTEGER record_a PK
        INTEGER record_b PK
        BLOB form_hash_a
        BLOB form_hash_b
        BLOB match_blob "наблюдения [{category, rule, state, x, a, b}] — a/b: место элемента"
    }
    VERDICTS_CACHE {
        INTEGER namespace_id PK
        BLOB l4_policy_hash PK
        INTEGER record_a PK
        INTEGER record_b PK
        REAL score
        INTEGER tier
        INTEGER group_id
        BLOB meta_blob
    }
```

```sql
-- packages/eslint-plugin/storage/schema.sql.ts (доменно-слепая DDL-схема)
CREATE TABLE IF NOT EXISTS run_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS namespaces (
  namespace_id INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS layer_versions (
  namespace_id   INTEGER PRIMARY KEY REFERENCES namespaces(namespace_id),
  l1_norm_hash   BLOB NOT NULL,
  l2_index_hash  BLOB NOT NULL,
  l3_match_hash  BLOB NOT NULL,
  l4_policy_hash BLOB NOT NULL,
  df_epoch       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS files (
  file_id           INTEGER PRIMARY KEY AUTOINCREMENT,
  canonical_key     TEXT NOT NULL UNIQUE,
  mtime_ms          INTEGER NOT NULL,
  size_bytes        INTEGER NOT NULL,
  content_hash      BLOB NOT NULL,
  exported_api_hash BLOB NOT NULL,
  dts_stub          BLOB
);

CREATE TABLE IF NOT EXISTS records (
  record_id        INTEGER PRIMARY KEY AUTOINCREMENT,
  namespace_id     INTEGER NOT NULL REFERENCES namespaces(namespace_id),
  file_id          INTEGER NOT NULL REFERENCES files(file_id) ON DELETE CASCADE,
  parent_record_id INTEGER,
  local_key        TEXT NOT NULL,
  kind_code        INTEGER NOT NULL,
  name             TEXT NOT NULL,
  line_start       INTEGER NOT NULL,
  line_end         INTEGER NOT NULL,
  size_metric      INTEGER NOT NULL,
  form_hash        BLOB NOT NULL,
  UNIQUE(namespace_id, file_id, local_key)
);
CREATE INDEX IF NOT EXISTS idx_records_ns_file ON records(namespace_id, file_id);
CREATE INDEX IF NOT EXISTS idx_records_ns_hash ON records(namespace_id, form_hash);

-- ПОТОК 1: точные канонические значения (msgpackr + zstd level 1)
CREATE TABLE IF NOT EXISTS record_blobs (
  record_id INTEGER PRIMARY KEY REFERENCES records(record_id) ON DELETE CASCADE,
  form_hash BLOB NOT NULL,
  form_blob BLOB NOT NULL
);

-- ПОТОК 2: словарь ключей (Epoch-Pinned DF-Rank изолирован по namespace_id)
CREATE TABLE IF NOT EXISTS posting_dict (
  feature_id   INTEGER PRIMARY KEY AUTOINCREMENT,
  namespace_id INTEGER NOT NULL REFERENCES namespaces(namespace_id),
  key_hash     BLOB NOT NULL,
  df_rank      INTEGER NOT NULL,
  df_count     INTEGER NOT NULL,
  is_stop      INTEGER NOT NULL DEFAULT 0,
  UNIQUE(namespace_id, key_hash)
);

CREATE TABLE IF NOT EXISTS postings (
  namespace_id INTEGER NOT NULL,
  feature_id   INTEGER NOT NULL,
  record_id    INTEGER NOT NULL,
  count        INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (namespace_id, feature_id, record_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_postings_record ON postings(record_id);

-- The relations of pieces: one edge for all four products, no namespace (§4.3).
-- Target: a file of the project, node_modules/<package>/<submodule>, or global#<name> (§1.3).
-- dst_file_id is NULL for the two targets that lie outside the repository; the key of
-- the row is the relation itself (source, target, kind, subkind), never a product.
CREATE TABLE IF NOT EXISTS edges (
  src_file_id   INTEGER NOT NULL,
  src_record_id INTEGER NOT NULL,
  dst_file_id   INTEGER,
  target_symbol TEXT NOT NULL,
  edge_kind     INTEGER NOT NULL,
  subkind       INTEGER NOT NULL DEFAULT 0,
  flags         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (src_file_id, src_record_id, target_symbol, edge_kind, subkind)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_edges_dst ON edges(dst_file_id, target_symbol);

CREATE TABLE IF NOT EXISTS match_cache (
  namespace_id  INTEGER NOT NULL,
  l3_match_hash BLOB NOT NULL,
  record_a      INTEGER NOT NULL,
  record_b      INTEGER NOT NULL,
  form_hash_a   BLOB NOT NULL,
  form_hash_b   BLOB NOT NULL,
  match_blob      BLOB NOT NULL,
  PRIMARY KEY (namespace_id, l3_match_hash, record_a, record_b)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS verdicts_cache (
  namespace_id   INTEGER NOT NULL,
  l4_policy_hash BLOB NOT NULL,
  record_a      INTEGER NOT NULL,
  record_b      INTEGER NOT NULL,
  score          REAL NOT NULL,
  tier           INTEGER NOT NULL,
  group_id       INTEGER,
  meta_blob      BLOB NOT NULL,
  PRIMARY KEY (namespace_id, l4_policy_hash, record_a, record_b)
) WITHOUT ROWID;
```

**Переезд `l1_norm_hash`.** Блок выше — текущая схема на диске: `l1_norm_hash` лежит в `layer_versions` — по строке на каждый namespace. L1 (нормализация) — общий слой, хеш у него **один на все четыре продукта** (§3.1), поэтому он и хранится один — в `run_meta` (`key = 'l1_norm_hash'`), а в `layer_versions` остаются продуктовые L2–L4 и `df_epoch`. Схему правит агент.

### **2.2. Почему ранее было 3 CSR и почему строго оптимальны 2 (а не 1 и не 3\)**

В ранних проработках существовали три раздельных CSR: InvertedCSR (инвертированные признаки CU/EU/UU), FactCSR (прямой построчный индекс фактов для FA) и SymbolRefsCSR (граф кросс-файловых ссылок FA)4. Причиной появления третьего индекса (FactCSR) был отказ от инвертированной индексации предикатов architecture.yaml: FA сканировал все 180 000 записей построчно для каждого правила.

Приведение всех продуктов к единому конвейеру мгновенно устраняет FactCSR — динамические ключи предикатов FA (fa:infer:\*, fa:entity:\*) укладываются в общий PostingCSR. В то же время дальнейшая редукция с **2 CSR до 1 CSR** математически невыгодна из\-за конфликта двух фундаментально разных шаблонов доступа: инвертированного поиска key\_hash \-\> \[(record\_id, count)\] (ширина записи 6 байт: Uint32 \+ Uint16) и двунаправленного помеченного графа src \<-\> (dst, edgeMeta, labelId) (прямой \+ обратный обход с 12 байтами на ребро).

Ниже приведён точный побайтовый расчёт для корпуса 30 000 файлов (210 000 записей, 4.55 млн постингов EU/UU/CU \+ 1.25 млн динамических постингов FA \= 5.80 млн постингов, 350 000 \+ 12 000 \= 362 000 уникальных ключей, 240 тыс. файловых импортов \+ 450 тыс. символьных ссылок \= 690 000 направленных рёбер)4:

| Вариант CSR в RAM | Состав буферов (TypedArray) | Уникальных ключей в словаре | Ядро CSR (МБ) | Дельта к 3 CSR | Инженерный вердикт |
| :---- | :---- | :---- | :---- | :---- | :---- |
| **3 CSR (старый антипаттерн)** | InvertedCSR (31.50 МБ) \+ FactCSR (22.44 МБ) \+ SymbolRefsCSR (13.38 МБ) | 350 000 \+ 2.16M фактов | **67.32 МБ** | базовая | Избыточный row-store FactCSR ломает унификацию FA4 |
| **2 CSR (целевой оптимум)** | **PostingCSR** (39.14 МБ ядра \+ 1.81 МБ dfRanks/stopFlags) \+ **EdgeCSR** (15.48 МБ Fwd+Rev) | 362 000 | **54.62 МБ** *(56.43 МБ с DF)* | **\-12.70 МБ (-18.9%)** | Оптимум: 0 сканов GC, O(1) zero-copy срезы для поиска и графа4 |
| **1 CSR (гиперунификация, с потерей)** | 1 PostingCSR с расширением записи 6 Б \-\> 8 Б | 872 000 (+140.9%) | **67.90 МБ** | \+0.58 МБ (+0.9%) | Теряет target\_symbol / action\_mask; 510k синтетических ключей рёбер4 |
| **1 CSR (гиперунификация, без потерь)** | 1 PostingCSR с расширением записи 6 Б \-\> 12 Б | 872 000 (+140.9%) | **96.62 МБ** | **\+29.30 МБ (+43.5%)** | 5.80 млн обычных постингов платят +6 Б «налога на граф» (34.80 МБ), остальное до +42.00 МБ — рёбра и словарь; итог +42.00 МБ хуже 2 CSR |

В дополнение к двум CSR для фильтрации по 210 000 записям используется плотный Uint32Array BitSet размером ⌈210 000 / 8⌉ \= 26 250 байт ≈ **25.63 КиБ**4, который целиком помещается в L1-кэш ядра CPU и позволяет пересекать маски where, ignore и динамических ключей за микросекунды.

```ts
// packages/utils/csr/posting-csr.ts (чистые структуры поверх одного ArrayBuffer)
export interface PostingCsrView {
  readonly featureCount: number;
  readonly postingCount: number;
  readonly keyHashes: BigUint64Array;  // [featureCount], отсортирован для бинпоиска O(log F)
  readonly offsets: Uint32Array;       // [featureCount + 1], границы среза [offsets[i], offsets[i+1])
  readonly recordIds: Uint32Array;     // [postingCount], 4 байта на постинг
  readonly counts: Uint16Array;        // [postingCount], 2 байта (кратность внутри записи)
  readonly dfRanks: Uint32Array;       // [featureCount], замороженный Epoch-Pinned DF-Rank (+1.45 МБ)
  readonly stopFlags: Uint8Array;      // [featureCount], 1 = is_stop (+0.36 МБ)
}

// packages/utils/csr/edge-csr.ts
export interface EdgeCsrView {
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly fwdOffsets: Uint32Array;    // [nodeCount + 1]
  readonly dstNodeIds: Uint32Array;    // [edgeCount]
  readonly edgeMeta: Uint32Array;      // [edgeCount]: bits[0..7]=subkind, bits[8..15]=edgeKind, bits[16..31]=flags
  readonly labelIds: Uint32Array;      // [edgeCount]: индекс в интернированной таблице имён символов
  readonly revOffsets: Uint32Array;    // [nodeCount + 1]
  readonly revSrcIds: Uint32Array;     // [edgeCount]
  readonly revEdgeIdx: Uint32Array;    // [edgeCount]: O(1) ссылка в edgeMeta/labelIds
  readonly labelTable: readonly string[];
}
```

### **2.3. Однопроходный IndexRunner: запись CU, UU, EU и FA за один парсинг**

IndexRunner (packages/eslint-plugin/runner/index-runner.ts) — единственный владелец ts-morph Project и TypeChecker в монорепозитории. Карантин TypeScript Compiler API в одном модуле также страхует продукты от будущего перехода экосистемы на TypeScript 7 (tsgo, где in-process JS API заменяется межпроцессным протоколом) или от подключения быстрых парсеров вроде oxc-parser для синтаксических проходов без TypeChecker6.

IndexRunner разбит на четыре шага.

**Шаг 1. Грязные файлы режутся на батчи.** Вход — `dirtyFileIds` (холодный прогон: все ~30 000; PR: ~25). Файлы режутся на батчи по 200 в топологическом порядке: импортируемое раньше импортирующего, чтобы отношения `import` и `export` (§4.3) были известны к моменту, когда они понадобятся.

```mermaid
flowchart LR
    DIRTY["dirtyFileIds"] --> BATCH["partitionTopologicalBatches(200)"]
    BATCH --> POOL["2 Normalize-воркера"]
```

**Шаг 2. Один `SourceFile` — одна нормальная форма — четыре проекции.** Каждый файл парсится **один раз**. Дальше работа идёт в три приёма, и они одни и те же для каждого куска файла (§2.6):

1. **Слой 1 — как написано.** Из `SourceFile` читаются виды узлов (`ts.SyntaxKind`), имена, текст в диалекте. Ничего не переводится.
2. **L1 (нормализация) — слой 2: нормальная форма и отношения.** Один stateless-кодек на вид исходника (`ts-canonical-ir.ts`, нормализатор сущности, `canonical-css.ts`, `tailwind-css.ts`, `styled-css.ts`, `react-html.ts` — все в `@md-code/utils/normalize/`) считает форму каждого куска **и его отношения**. Вызывает кодек **IndexRunner — один раз на файл**, а не тап: до того, как файл увидит хоть один продукт. Кодек не знает ни одного продукта, у результата нет префикса и нет namespace — L1 общая для всех четырёх.
3. **Слой 3 — проекции.** Каждый активный тап берёт из **той же** готовой формы свою проекцию и пишет её под своим `namespace_id`. Одна форма — четыре тела записи. Отношения тап не трогает: они уже посчитаны и уйдут в `edges` общими.

Это и есть «один парсинг — запись на продукт»: парсинг один, форма одна, записей четыре, и ни одно значение не считается дважды.

```mermaid
flowchart LR
    SF["SourceFile + TypeChecker"] --> CODEC["кодек utils/normalize — вызван IndexRunner ОДИН раз на файл"]
    CODEC --> L1["слой 1: как написано"]
    CODEC --> IR["L1 (нормализация): нормальная форма кусков + их отношения"]
    IR --> T1["тап CU: своя проекция"]
    IR --> T2["тап UU: своя проекция"]
    IR --> T3["тап EU: своя проекция"]
    IR --> T4["тап FA: своя проекция"]
    L1 -.->|"FA судит оригинал: kind, location"| T4
    IR -.->|"отношения: общий результат, мимо тапов"| REL["edges — без namespace"]
```

Кто здесь что делает: **кодек** — это **L1 (нормализация)** (слой 1 + слой 2 + отношения); он не знает продуктов и вызывается один раз; **тапы** — продуктовая проекция (слой 3), каждый берёт готовое и ничего не считает заново. Отношения идут в `edges` напрямую из результата кодека — тапы их даже не видят.

**Шаг 3. Два потока из одной формы.** Каждая проекция пишется в два места: **Поток 1** — точные значения проекции (что продукт увидит, когда маска назовёт запись); **Поток 2** — то, по чему запись найдут, и он состоит из двух частей с разным владельцем: **продуктовые ключи** (`stream2Postings` → `postings` → `PostingCSR`, с префиксом `cu:` / `uu:` / `eu:` / `fa:`) — их эмитит тап; **общие отношения** (→ `edges` → `EdgeCSR`, без префикса) — их вернул кодек на слое 2, и IndexRunner пишет их один раз, мимо тапов. Ни одно значение не дублируется в оба потока. Сама нормальная форма ни в один поток не пишется — она жила только до конца шага 2 (§2.1, §2.6).

```mermaid
flowchart LR
    T1["четыре проекции одной формы"] --> S1["Поток 1: msgpackr + zstd → record_blobs"]
    T1 --> S2["Поток 2, продуктовая часть: BLAKE2b-64 ключей → postings → PostingCSR"]
    CODEC["результат кодека: отношения куска"] --> S3["Поток 2, общая часть: edge_kind + subkind + target → edges → EdgeCSR"]
```

Обе части Потока 2 — «по чему находят», но владелец разный: ключи `postings` — продукты (`cu:` / `uu:` / `eu:` / `fa:`), рёбра `edges` — никто из них, они общие. Поэтому `PostingCSR` пересобирается по продукту, а `EdgeCSR` — один на всех.

**Шаг 4. Батч освобождается и фиксируется.** `sourceFile.forget()` возвращает память арен TypeChecker; воркеры Фазы 1 завершаются; результат пишется одной транзакцией и одним атомарным снимком `index.csr.bin`.

```mermaid
flowchart LR
    S1["Поток 1 + Поток 2"] --> FREE["forget() + terminate()"]
    FREE --> COMMIT["Single-Writer TX + atomic index.csr.bin"]
```

```ts
"use strict";

// packages/eslint-plugin/runner/index-runner.ts — the sole owner
// of the ts-morph Project and TypeChecker in the monorepo (§2.3). One parse per
// batch, all taps go through one SourceFile (§2.3, step 2). The quarantine
// of the TypeScript Compiler API in one module shields the products from the
// ecosystem moving to TypeScript 7 (tsgo) or fast parsers.
//
// The `runSinglePassBatch` block — verbatim from §2.3.
// Calls were NOT fitted to real @md-code/utils signatures: encodeBlobZstd(value: unknown)
// and NormalizerTap/EmittedRecord already match the contract.

import { Project, ts, type SourceFile, type Node, type TypeChecker } from "ts-morph";
import { blake2b64 } from "@md-code/utils/hash/layer-hash";
import { encodeBlobZstd } from "@md-code/utils/csr";
import { tsFunctionToCanonicalIr, tsModuleRelations } from "@md-code/utils/normalize/ast";
import type { Relation } from "@md-code/utils/normalize";

import { resolveRelationTarget } from "./relation-targets";
import type { PathCanonicalizer } from "../paths";
import type { EmittedRecord, NormalizedFile, NormalizedPiece, NormalizerTap } from "../rule/types";

/** The one resolution function of the run, as §1.3 defines it: one specifier, one answer. */
type SpecifierResolver = (specifier: string, fromCanonicalFile?: string) => string | null;

/** The result of one batch: file updates and records per namespace. */
export interface BatchResult {
	readonly fileUpdates: Array<{
		readonly fileId: number;
		readonly exportedApiHash: bigint;
		readonly dtsStubBlob: Uint8Array;
	}>;
	readonly byNamespace: Map<
		string,
		Array<{
			readonly fileId: number;
			readonly record: EmittedRecord;
			readonly stream1Blob: Uint8Array;
		}>
	>;
	/**
	 * The relations of the batch's files, as §4.3 wants them in `edges`: ONE set for all four
	 * products, no namespace. The source is named here by its pair `(srcFileId, srcLocalKey)`,
	 * because `record_id` exists only after the session inserts the records.
	 */
	readonly edges: readonly EdgeDraft[];
	/** The finished normal form of each file of the batch — what every tap projected. */
	readonly files: readonly NormalizedFile[];
}

/**
 * One relation of the batch, before it becomes a row of `edges`.
 *
 * `srcFileId` + `srcLocalKey` name the piece that acts: the codec knows no database, so it
 * names the piece the way the file writes it, and the session resolves the pair to a
 * `src_record_id` once the records are inserted (§4.3: the edge belongs to the piece).
 * `dstFileId` is NULL for a target that is not a file of the project — a
 * `node_modules/<package>/<submodule>` or a `global#<name>` (§1.3). The two are written as
 * NUMBERS, not names, so one consumer's `relation-codes.ts` is not another's: the codes come
 * from `rule/relation-codes.ts` in the session, the only place that writes the table.
 */
export interface EdgeDraft {
	readonly srcFileId: number;
	readonly srcLocalKey: string;
	readonly dstFileId: number | null;
	/** `<canonical key>#<symbol>` | `node_modules/<pkg>/<submodule>` | `global#<name>` (§1.3). */
	readonly targetSymbol: string;
	/** The relation's NAME, in the document's vocabulary (§4.3); coded at the write. */
	readonly kind: string;
	/** The refinement of the relation; `null` when §4.3 gives none. */
	readonly subkind: string | null;
}

/**
 * Extract the exported API and the .d.ts stub of one file (§2.3, step 4).
 * Returns the exported-API hash and the compressed .d.ts stub.
 *
 * The stub is built by the native TypeScript declaration emit through ts-morph:
 * `sourceFile.getEmitOutput({ emitOnlyDtsFiles: true })` under `declaration` compilation
 * emits .d.ts text — the declaration of each export with types, WITHOUT the implementation
 * bodies (exactly what makes it 5–10x lighter than full TSX). An export whose
 * declaration cannot be inferred is marked with a diagnostic — such a stub is not
 * created (skipped), see the report.
 */
const buildDtsStub = (sourceFile: SourceFile): string | null => {
	const output = sourceFile.getEmitOutput({ emitOnlyDtsFiles: true });
	if (output.getDiagnostics().length > 0) return null;
	const text = output.getOutputFiles().map((f) => f.getText()).join("\n").trim();
	return text.length > 0 ? text : null;
};

const extractFileApiAndStub = (
	fileId: number,
	sourceFile: SourceFile,
	_checker: TypeChecker | null,
): BatchResult["fileUpdates"][number] => {
	// The canonical API text — the full text of the file squashed to one line
	// (a stable hash, independent of spaces and line breaks).
	const apiText = sourceFile.getFullText().replace(/\s+/g, " ").trim();
	const exportedApiHash = blake2b64(apiText);
	// The .d.ts stub: the native declaration emit. If the declaration is not inferred —
	// skip it (empty stub), see the report.
	const stub = buildDtsStub(sourceFile);
	const dtsStubBlob = encodeBlobZstd({ text: stub ?? "" });

	return { fileId, exportedApiHash, dtsStubBlob };
};
/**
 * The name of a piece of a file, as §2.3 step 2 spells it: the name the source itself wrote. The
 * codec of `@md-code/utils` names a piece when it normalizes it; this reads the same name off the
 * declaration, so one piece has ONE name through the whole run. `null` when the node declares no
 * name a local key can be made of.
 */
const pieceNameOf = (node: ts.Node): string | null => {
	if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
		return node.name?.getText() ?? null;
	}
	if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) return node.name.getText();

	return null;
};

/**
 * Build the SHARED normal form of one file (§1.2 «the common thing is built once», §2.3 step 2).
 *
 * The level-1 codec of `@md-code/utils` is the only normalizer here, and it runs ONCE for the file:
 * `tsModuleRelations` counts the relations between pieces — `import`, `typeImport`, `export`,
 * `declare` with `extends`/`implements`; `tsFunctionToCanonicalIr` builds the canonical form of each
 * function piece together with the relations of that body. Everything the taps below project comes
 * from this call — no product normalizes a second time, and no tap counts a relation (§4.3). The
 * targets stay as the source wrote them: naming where a target lives is the plugin's job
 * (`relation-targets.ts`). The walk is over the compiler nodes, so the kind code is the parser's
 * own number and no list of kinds exists in plugin code (§1.3).
 */
const normalizeFile = (sourceFile: SourceFile, fileKey: string): NormalizedFile => {
	const relations: Relation[] = [...tsModuleRelations(sourceFile.getFullText(), fileKey)];
	const pieces: NormalizedPiece[] = [];

	const visit = (node: ts.Node): void => {
		const name = pieceNameOf(node);
		if (name !== null && ts.isFunctionLike(node)) {
			// The codec is asked for the piece's own text and the file name — it reads the language
			// and nothing else; the plugin's parse is not given to it.
			const normalized = tsFunctionToCanonicalIr(node.getText(), fileKey);
			if (normalized.canonical !== null) {
				const lineStart = sourceFile.getLineAndColumnAtPos(node.getStart()).line;
				const lineEnd = sourceFile.getLineAndColumnAtPos(node.getEnd()).line;
				pieces.push({
					localKey: name,
					parentLocalKey: null,
					// The parser's own vocabulary names the kind (§1.3): one number, from one source.
					kindCode: node.kind,
					name,
					lineStart,
					lineEnd,
					sizeMetric: lineEnd - lineStart + 1,
					formHash: blake2b64(JSON.stringify(normalized.canonical)),
					canonical: normalized.canonical,
				});
				relations.push(...normalized.relations);
			}
		}
		node.forEachChild(visit);
	};
	sourceFile.compilerNode.forEachChild(visit);

	return { fileKey, pieces, relations };
};
/**
 * The draft of one `edges` row (§4.3). The relation arrives from the codec with its target as the
 * source wrote it; here the target is named WHERE it lives — a project file, a package under
 * `node_modules`, or a global (§1.3) — because only the plugin knows the repository, its aliases
 * and its tsconfig. The relation keeps its NAME and its SUBKIND: the numeric codes are assigned
 * once, where the table is written (`rule/relation-codes.ts`), so the runner never hardcodes a
 * number and one consumer's vocabulary is not another's.
 */
const edgeDraftOf = (
	srcFileId: number,
	relation: Relation,
	fileKey: string,
	canonicalizer: PathCanonicalizer,
	fileIdOf: (canonicalKey: string) => number | null,
): EdgeDraft => {
	const target = resolveRelationTarget(relation, canonicalizer, fileKey);

	return {
		srcFileId,
		// The piece that acts, as the codec named it: its `record_id` is resolved by the session
		// once the records are inserted (§4.3 — the edge belongs to the piece, not to a product).
		srcLocalKey: relation.from,
		// NULL for every target that is not a file of the project: a `node_modules/…` or a
		// `global#…`. The row counts either way.
		dstFileId: target.fileKey === null ? null : fileIdOf(target.fileKey),
		targetSymbol: target.targetSymbol,
		kind: relation.kind,
		subkind: relation.subkind,
	};
};

/**
 * Run one batch of files through all active taps: one parse per file, ONE shared normal form,
 * four projections (§2.3 step 3). Returns fileUpdates (exported_api_hash + dts stub per file),
 * byNamespace (records with stream1Blob), the finished normal forms and the relations of the
 * batch as EdgeDrafts — the relations are one set for the whole batch, not one per product (§4.3).
 */
export const runSinglePassBatch = (
	batchFileIds: readonly number[],
	fileKeyOf: (id: number) => string,
	osPathOf: (key: string) => string,
	dtsStubDeps: ReadonlyMap<string, string>,
	activeTaps: ReadonlyArray<{ readonly tap: NormalizerTap<unknown>; readonly config: unknown }>,
	/** The canonicalizer of the run — the only resolver of a §1.3 specifier, §1.3. */
	canonicalizer: PathCanonicalizer,
	/**
	 * The id of a file of the batch by its canonical key. A target OUTSIDE the batch has no id
	 * here (the runner holds no database); the session resolves it when it writes the row, so
	 * `dstFileId` is null for it and the row still counts (§4.3).
	 */
	fileIdOf: (canonicalKey: string) => number | null,
): BatchResult => {
	const needsChecker = activeTaps.some((t) => t.tap.needsTypeChecker);
	const project = new Project({
		skipAddingFilesFromTsConfig: true,
		compilerOptions: { skipLibCheck: true, declaration: true, jsx: ts.JsxEmit.Preserve },
	});

	// 1. Cross-batch dependencies are substituted with compact .d.ts stubs
	// (5–10x lighter than full TSX).
	for (const [depKey, stubText] of dtsStubDeps) {
		project.createSourceFile(osPathOf(depKey).replace(/\.tsx?$/, ".d.ts"), stubText, { overwrite: true });
	}

	// 2. Each of the 200 target files is parsed EXACTLY once for all
	// active rules.
	const loaded = batchFileIds.map((fileId) => {
		const fileKey = fileKeyOf(fileId);
		return { fileId, fileKey, sourceFile: project.addSourceFileAtPath(osPathOf(fileKey)) };
	});

	const checker = needsChecker ? project.getTypeChecker() : null;
	const byNamespace = new Map<string, Array<{ fileId: number; record: EmittedRecord; stream1Blob: Uint8Array }>>();
	for (const { tap } of activeTaps) byNamespace.set(tap.namespace, []);

	const fileUpdates: BatchResult["fileUpdates"] = [];
	const edges: EdgeDraft[] = [];
	const files: NormalizedFile[] = [];
	for (const { fileId, fileKey, sourceFile } of loaded) {
		// The shared layer is built ONCE per file, before any product sees it (§1.2, §2.3
		// step 2): the codec writes the normal form of every piece and the relations between
		// them, and every tap below only PROJECTS that form.
		const file = normalizeFile(sourceFile, fileKey);
		files.push(file);
		for (const { tap, config } of activeTaps) {
			const emitted = tap.extract(file, checker, config);
			const bucket = byNamespace.get(tap.namespace)!;
			for (const record of emitted) {
				bucket.push({ fileId, record, stream1Blob: encodeBlobZstd(record.stream1Form) });
			}
		}
		// The edges of one file are collected here — the relations belong to the FILE, not to
		// a product, so one file yields ONE set of drafts (§4.3). The source of each edge is
		// the piece the codec named; its `record_id` is resolved by the session, once the
		// records are inserted.
		for (const relation of file.relations) {
			edges.push(edgeDraftOf(fileId, relation, fileKey, canonicalizer, fileIdOf));
		}
		fileUpdates.push(extractFileApiAndStub(fileId, sourceFile, checker));
	}

	for (const { sourceFile } of loaded) sourceFile.forget();
	return { fileUpdates, byNamespace, edges, files };
};
```

Работа пула строго двухфазна6. В Фазе 1 работают 2 Normalize-воркера по 200 файлов с плановым пересозданием каждые 20 батчей для возврата фрагментированных арен TypeChecker ОС (расчётный пик \~1.78 ГБ RAM с учётом 18% запаса под V8 GC; после последнего батча воркеры завершаются worker.terminate(), сбрасывая RSS до \~250 МБ)6. В Фазе 2 поднимаются 4 лёгких Match-воркера без ts-morph (\~127 МБ RAM на воркер, суммарный пик \~0.87 ГБ) с { readonly: true } подключением к SQLite WAL; на границе синхронного ESLint главный поток ожидает пул через Atomics.wait() и SharedArrayBuffer из @md-code/utils/chain/6.

### **2.4. Отделение font-size: ANY от font-size: 16px и симметричное построение динамических индексов FA**

Непрерывные CSS-свойства (font-size: 16px vs 1em vs 17px vs 19px, padding: 18px vs 14px, \#f0f0f0 vs \#fafafa) невозможно индексировать по точному значению: иначе близкие по величине компоненты никогда не пересекутся в PostingCSR. В то же время утрата точного 16px или 18px сделала бы невозможным непрерывный расчёт сходства ![][image1] в матчере22.

`CanonicalCssDecl` — нормальная форма одного значения в CSS; место этого вида среди остальных (вид узла, тело функции, сущность, токен класса, разметка) и кто из четырёх продуктов его читает — §2.6.

Разделение происходит так: кодек `@md-code/utils/normalize/css/` вызывается **один раз на файл** (IndexRunner, §2.3) и отдаёт `CanonicalCssDecl[]`; затем **внутри тапа продукта** — строго до передачи `EmittedRecord` в IndexRunner — из готовых деклараций эмитятся продуктовые ключи. Точное значение 16px (вместе с канонизированным 1em \-\> 16px, сырым текстом и типом литерала) записывается исключительно в Поток 1 (EmittedRecord.stream1Form), сжимается через msgpackr \+ zlib.zstdCompressSync(level=1) (встроен в Node.js начиная с v22.15+, расчётная скорость \~510 МБ/с на сжатие и \~1 550 МБ/с на распаковку6) и сохраняется в record\_blobs SQLite. В Поток 2 (EmittedRecord.stream2Postings \-\> IndexRunner \-\> PostingCSR) для непрерывных свойств попадает только ключ присутствия свойства **`cu:styles:prop:font-size`**, семантически эквивалентный **font-size: ANY**; для свойств, чьё значение — только ключевые слова (так решает грамматика CSS, а не список в коде), дополнительно эмитится точный токен `cu:styles:exact:display=flex`.

Динамические индексы FA строятся по той же механике: `CanonicalCssDecl[]` вернул кодек — один вызов на файл (IndexRunner, §2.3), и **тап FA** (`NormalizerTap.extract`) прогоняет по готовым декларациям скомпилированный из `architecture.yaml` список предикатных ключей: ключ `fa:infer:framework.css.templates.any.literals.any.kind=dimension` (семантический аналог css.literal.kind: dimension / ANY value) уходит в stream2Postings \-\> PostingCSR, а конкретная строка "18px" остаётся в Потоке 1 (record\_blobs) для фильтрации по notIn: \["0", "1px", ...\] и подстановки {literals} в сообщение об ошибке4.

```ts
// packages/utils/normalize/css/canonical-css.ts (stateless)
export type CssValueKind = "dimension" | "hash" | "number" | "percentage" | "keyword" | "shadow" | "expr";

export interface CanonicalCssDecl {
  readonly elementPath: string;
  readonly prop: string;
  readonly rawText: string;
  readonly kind: CssValueKind;
  readonly canonicalNumeric: number | null; // "1em" -> 16, "16px" -> 16, "18px" -> 18
  readonly canonicalUnit: string | null;
  readonly canonicalHex: string | null;     // "#1a1a1aff"
  readonly isThemeExpr: boolean;
  readonly sourceDialect: "css" | "scss" | "styled-components" | "tailwind";
  readonly sourceToken?: string;
}

// packages/component-uniqueness/index/spec.ts (Поток 2 CU -> передаётся в IndexRunner)
import { blake2b64 } from "@md-code/utils/hash";
import type { CanonicalCssDecl } from "@md-code/utils/normalize/css/canonical-css";

// "Дискретное" свойство — не список в коде, а вопрос к грамматике CSS (css-tree,
// уже подключённой как css.grammarValidation): у дискретного свойства значение —
// конечное множество ключевых слов. Список "дискретных" свойств в коде запрещён.
const isKeywordOnly = (prop: string): boolean => csstree.lexer.matchProperty(prop, "*").isPropDeclared();

export const emitCuStylePostings = (
  decls: readonly CanonicalCssDecl[],
): Array<{ readonly keyHash: bigint; readonly count: number }> => {
  const counts = new Map<bigint, number>();
  const inc = (key: string) => {
    const h = blake2b64(key);
    counts.set(h, (counts.get(h) ?? 0) + 1);
  };
  for (const d of decls) {
    // 1. Ключ наличия = "<prop>: ANY" (напр. "cu:styles:prop:font-size").
    //    Конкретное "16px" сюда НЕ попадает — оно остаётся в stream1Form -> record_blobs!
    inc(`cu:styles:prop:${d.prop}`);
    // 2. Точный токен — только если свойство принимает одни ключевые слова
    if (d.kind === "keyword" && isKeywordOnly(d.prop)) {
      inc(`cu:styles:exact:${d.prop}=${d.rawText.trim().toLowerCase()}`);
    }
  }
  return Array.from(counts, ([keyHash, count]) => ({ keyHash, count }));
};

// packages/follow-architecture/index/spec.ts (симметричный Поток 2 FA из YAML)
export interface CompiledDynamicIndexKey {
  readonly keyString: string; // "fa:infer:framework.css.templates.any.literals.any.kind=dimension"
  readonly keyHash: bigint;   // blake2b64(keyString) — вычисляется, в тексте не приводится
  readonly test: (stream1Record: FaNormalizedRecord) => boolean;
}

export const emitFaDynamicPostings = (
  stream1Record: FaNormalizedRecord,
  compiledKeys: readonly CompiledDynamicIndexKey[],
): Array<{ readonly keyHash: bigint; readonly count: number }> => {
  const out: Array<{ readonly keyHash: bigint; readonly count: number }> = [];
  for (const spec of compiledKeys) {
    if (spec.test(stream1Record)) out.push({ keyHash: spec.keyHash, count: 1 });
  }
  return out;
};
```

### **2.5. Общая нормальная форма функции: одна для всех, кто работает с функциями**

Здесь — нормальная форма **функции**; для всех остальных видов исходника (вид узла, сущность, значение в CSS, токен класса, разметка) — §2.6.

Функцию читают два продукта — UU (сравнивает пары) и FA (судит по правилам YAML). Оба читают **одну** нормальную форму (§2.5): UU берёт `signature`, `unigrams`, `leaves`, `steps`; FA — `kind`, `calls`, `returns`, `branches`. Правила YAML спрашивают у функции то же, что лежит в записи UU: `calls` (3 правила), `returns` (4), `branches` (2), `assignments` (5). Один элемент — один раз, все переиспользуют.

**Решение.** Нормальная форма функции — **одна**, без префикса продукта. Её считает stateless-функция `@md-code/utils/normalize/ast/ts-canonical-ir.ts` (строка 71 таблицы §1.2): она не знает ни о FA, ни о UU. Продукты берут из неё своё.

#### Три слоя

Читатели — четыре продукта. Для **функции** их два, UU и FA; CU и EU читают другие нормальные формы (§2.6). В таблице сказано по каждому из четырёх, чтобы неполный список не выглядел как пропуск.

| Слой | Что в нём | Канонизируется? | CU | UU | EU | FA |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| **1. Как написано** | `kind` (`own`, `parent`, `ancestors`, `descendants`, `chain`), `location`, исходные имена | **нет** — это оригинал | — | — | — | читает: правила про оригинал (`jsdoc-required`, баррел, `no-props-drilling`) |
| **2. Нормальная форма** | `signature`, `calls`, `returns`, `branches`, `assignments`, `steps`, `leaves` — приведённые к общему виду | **да** — две ступени, ниже | — | читает | — | читает |
| **3. Форма продукта** | проекция нормальной формы под вопрос продукта | — | — | мультимножества для матчеров | — | поля, которые читают YAML-запросы |

**Что объединяет слои.** Нормальная форма несёт `origin` — обратную ссылку на узел оригинала. Любой результат в ней (match, ветка, шаг) отвечает на вопрос «где это было написано» — через `origin` → узел слоя 1 → координаты узла в файле: строка, начало и конец (§5.0 «Место наблюдения»).

```mermaid
flowchart LR
    SRC["исходник функции — как написано"] --> IR["нормальная форма: ts-canonical-ir.ts"]
    SRC --> L1["слой 1: слова return / if / switch, kind"]
    IR -->|"K1: if-с-присваиванием ≡ тернарник"| S1["SELECT — один узел"]
    IR -->|"K2, K3: тернарник = if + return; выходы по листьям выбора"| S2["RETURN — один узел, выходов = листьям"]
    IR -->|"K4: while ≡ for без инита и шага"| S3["LOOP — один узел"]
    IR -->|"C: switch ≠ if → два узла, 0.8 из таблицы"| S4["BRANCH{switch} против BRANCH{if}"]
    S1 --> UU["UU: мультимножества → матчеры"]
    S2 --> UU
    S3 --> UU
    S4 -->|"evidence 0.8"| UU
    L1 --> FA["FA: YAML-правила судят запись"]
    IR -.->|"branchCount — из формы"| FA
    IR -.->|"origin — обратно к узлу"| SRC
```

#### Канонизация — две ступени

| Ступень | Что делает | Как выглядит в таблицах ниже |
| :---- | :---- | :---- |
| **E — эквивалентность** | одно и то же → **один узел** | обе записи дают одинаковый узел; evidence **1.0** |
| **C — близость** | похожее, но не то же → **два узла** | узлы разные; evidence — из таблицы близости своего вида исходника |
| **N — не то** | разное остаётся разным | узлы разные, записи в таблице близости нет; evidence **0** (`mismatch`) |

**Один формат на все виды исходника.** В каждой таблице одни и те же столбцы: `#`, **запись A**, **запись B**, **ступень**, **во что превращается A**, **во что превращается B**, **evidence**. Числа в столбцах «узел» сняты прогоном кодека на каждой строке таблицы (а не выведены из текста); столбец evidence читается матчером CU или UU при сравнении пары и приходит в `evidence` готовым `x` наблюдения (§5.0).

#### Код (`ts-canonical-ir.ts`; таблица близости — `normalize/ast/kind-closeness.ts`)

Узлы нормальной формы: `RETURN` — **выход** (путь, которым функция возвращает значение; у `return` с выбором выходов столько, сколько листьев в выборе); `SELECT` — выбор одного из двух значений по условию; `BRANCH{if}` / `BRANCH{switch}` — ветвление с телом-операторами; `LOOP` — цикл; `BREAK` — выход из цикла или `switch`.

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| K1 | `x = c ? a : b;` | `if (c) { x = a; } else { x = b; }` | **E** | `SELECT` ×1 | `SELECT` ×1 | 1.0 |
| K2 | `return c ? a : b;` | `if (c) { return a; } else { return b; }` | **E** | `RETURN` ×2 (выходы `a`, `b`) + `SELECT` ×1 | `RETURN` ×2 + `SELECT` ×1 | 1.0 |
| K3 | `return c ? a : c2 ? b : e;` | `if (c) { return a; } else if (c2) { return b; } else { return e; }` | **E** | `RETURN` ×3 (выходы `a`, `b`, `e`) + `SELECT` ×2 | `RETURN` ×3 + `SELECT` ×2 | 1.0 |
| K4 | `while (c) {…}` | `for (; c;) {…}` | **E** | `LOOP` ×1 | `LOOP` ×1 | 1.0 |
| K5 | `let t = a + b; f(t);` (`t` прочитана один раз) | `f(a + b);` | **E** | `t` подставлена | — | 1.0 |
| K6 | `x + (-y)` | `x - y` | **E** | `Bin{-}` | `Bin{-}` | 1.0 |
| K7 | `for (init; c; step) {…}` | `while (c) {…}` с шагом внутри тела | **C** | `LOOP{for}` | `LOOP{while}` | **0.5** |
| K8 | цепочка `if / else if` | `switch (x) {…}` | **C** | `BRANCH{if}` | `BRANCH{switch}` | **0.8** |
| K9 | `if (c) { foo(); } else { bar(); }` | — | **N** | `BRANCH{if}` ×1 (тело — операторы, не выбор значения) | — | — |
| K10 | `if (c) { x = a; }` (без `else`) | — | **N** | `BRANCH{if}` ×1 (не всегда присваивает) | — | — |
| K11 | `switch (x) { case 1: y = a; break; default: y = b; }` | — | **N** | `BRANCH{switch}` ×1, `BREAK` ×0 | — | — |
| K12 | `BRANCH` | `LOOP` | **N** | `BRANCH{if}` | `LOOP{while}` | **0** (разные семейства) |
| K13 | `x = c ? a : c2 ? b : e;` | `switch (true) { case c: x = a; break; case c2: x = b; break; default: x = e; }` — каждая ветка присваивает **одно имя** и заканчивается `break` | **E** | `SELECT` ×2 + `Assign` ×1 | `SELECT` ×2 + `Assign` ×1 — тот же выбор значения | 1.0 |
| K14 | цепочка `if / else if / else`, каждая ветка присваивает одно имя | тернарник с теми же условиями | **E** | `SELECT` ×(веток − 1) + `Assign` ×1 | `SELECT` ×(веток − 1) + `Assign` ×1 | 1.0 |


#### Разметка (`react-html.ts`; таблица близости — `normalize/markup/tag-closeness.ts`)

Узел нормальной формы — тег. Таблица близости считает только относительно `div` (в ней шесть записей: `article`, `header`, `footer`, `figure`, `p`, `h2`); у `section`, `main`, `nav` и остальных записей нет → с `div` они не близки.

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| H1 | `<b>x</b>` | `<strong>x</strong>` | **E** | `strong` | `strong` | 1.0 |
| H2 | `<i>x</i>` | `<em>x</em>` | **E** | `em` | `em` | 1.0 |
| H3 | `<article>` | `<div>` | **C** | `article` | `div` | **0.7** |
| H4 | `<header>` | `<div>` | **C** | `header` | `div` | **0.7** |
| H5 | `<footer>` | `<div>` | **C** | `footer` | `div` | **0.7** |
| H6 | `<figure>` | `<div>` | **C** | `figure` | `div` | **0.6** |
| H7 | `<p>` | `<div>` | **C** | `p` | `div` | **0.3** |
| H8 | `<h2>` | `<div>` | **C** | `h2` | `div` | **0.2** |
| H9 | `<section>` | `<div>` | **N** | `section` | `div` | **0** (в таблице нет) |
| H10 | `<img>` | `<a>` | **N** | `img` | `a` | **0** |

#### Стили (`canonical-css.ts`, `styled-css.ts`, `tailwind-css.ts`; таблица близости — `normalize/css/value-closeness.ts`)

Узел нормальной формы — декларация `свойство: значение` с числом (`canonicalNumeric`) или цветом (`canonicalHex`).

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| S1 | styled: `padding: 18px` | Tailwind: `p-[18px]` | **E** | `padding: dimension 18` | `padding: dimension 18` | 1.0 |
| S2 | `font-size: 1em` | `font-size: 16px` | **E** | `font-size: dimension 16` | `font-size: dimension 16` | 1.0 |
| S3 | `padding: 18px` | `padding: 14px` | **C** | `padding: 18` | `padding: 14` | `1 − |18−14| / 18` = **0.777778** |
| S4 | `background: #f0f0f0` | `background: #fafafa` | **C** | `#f0f0f0` | `#fafafa` | `1 − ΔRGB / 255` = **0.960784** |
| S5 | `box-shadow: 0 1px 3px #00000020` | `box-shadow: 0 1px 2px #00000018` | **C** | тень из 5 компонент | тень из 5 компонент | среднее по 5 компонентам = **0.883333** |
| S6 | `display: flex` | `display: grid` | **N** | ключевое слово `flex` | ключевое слово `grid` | **0** |

**Канонизация одна для всех.** В нормальной форме (слой 2) K2 — это одна запись, и никакой продукт не видит между её строками разницы: её нет. Сколько слов `return` **написано** в исходнике — знает не нормальная форма, а слой 1 («как написано»); его читает только правило FA («Пример 5 (FA)»).

**Близость — неполное совпадение, а не ноль.** Столбец evidence задаёт `x` наблюдения: тот же узел — `match`, 1.0; близкие узлы — `match` с evidence < 1 — значение берётся из таблицы близости своего вида исходника, не из формулы. Матчер читает значение и приносит его наблюдением — своих таблиц в продукте нет. `evidence` таблиц не знает (он доменно-слепой): значение приходит к нему готовым — `x` наблюдения и вес правила (`ruleWeights`: `scoreWeight` и `evidenceWeight`) — и входит в `raw` как взвешенная доля (§5). Близкая пара образует наблюдение `match` с правилом `<узел слева>~<узел справа>` (напр. `BRANCH{if}~BRANCH{switch}`): счётчики обоих узлов уменьшаются на 1, остаток считается как обычно.

#### Почему `kind` остаётся в оригинале

`kind.descendants` хранит вид узла **как написано** (`ConditionalExpression` против `IfStatement`), и на этом стоят правила: `jsdoc-required` спрашивает `kind.descendants.any.is = JSDoc`, баррел — `kind.descendants.none { is: { in: [FunctionDeclaration, …] } }`. Эти правила судат оригинал. Если канонизировать `kind`, правило JSDoc потеряет настоящий узел `JSDoc`.

**JSDoc: как привязать.** Правило `jsdoc-required` судит оригинал — «есть ли `/** */` над объявлением». JSDoc не часть смысла функции, в нормальной форме его нет. Он живёт в слое 1 и читается тапом FA (`normalize/tap.ts`) — поле записи `kind.descendants[].is = "JSDoc"` (§4.0). Второй реализации нет: `jsdoc-required` спрашивает запись через `matches()`, как и любое другое поле.

| Вопрос правила | Где ответ |
| :---- | :---- |
| это объявление функции? | `kind.own ∈ [FunctionDeclaration, MethodDeclaration, ArrowFunction, FunctionExpression]` — слой 1 |
| есть ли над ним JSDoc? | `docsOf(узел)` или `kind.descendants.any.is = JSDoc` — слой 1, функция `docsOf` |
| где это написано? | `line` у узла `JSDoc` |

Второй реализации чтения JSDoc не появляется: правило читает готовое поле записи через ту же `matches()` (§4.0).

#### Что связано с `aliases`, а что нет

`aliases` из YAML через `@md-code/utils/fs` (`aliases.ts`, `canonical-path.ts`, `imports.ts`) питает **горизонталь** — связи между файлами: `imports[].resolved`, `links[].module`, рёбра `EdgeCSR`, `location.fileName`.

`kind.ancestors` / `kind.descendants` — это **вертикаль**: кто над кем внутри одного файла. Она считается из самого AST (`getParent()` / `getDescendants()`) и в `aliases` не нуждается.

Они встречаются в одном месте — **`kind.chain`** (считает тап FA `normalize/tap.ts`, §4.0): цепочка следует за отношением `call` и внутри файла, и **через** файл (`calcScore → Math.sqrt` — внутри, `PromoBox → Badge` — через файл). Для второго нужен `aliases`. Вертикаль от горизонтали не зависит — так и должно быть.

| Поле | Ось | Зависит от `aliases`? |
| :---- | :---- | :---- |
| `kind.ancestors`, `kind.descendants`, `kind.parent`, `kind.own` | вертикаль — внутри файла | нет |
| `imports[]`, `links[]`, `edges`, `location.fileName` | горизонталь — отношения между кусками (§4.3) | да |
| `kind.chain` | обе | да, когда цепочка идёт через файл |

`aliases` нужен горизонтали потому, что цель отношения — `<module>#<symbol>`, а модуль код называет именем, которое разрешается только через алиасы (§1.3). Вертикаль цели-модуля не имеет: предок и потомок — в одном файле.

### **2.6. Общая нормальная форма для всех видов исходника: что единое, что нет**

§2.5 описал три слоя для функции. Функция — один вид исходника; слои те же для всех остальных. Разное — чей словарь стоит в слое 1 и какой кодек считает слой 2. Перечислять виды узлов, тегов и токенов не нужно и нельзя: они уже описаны в словарях парсеров — `ts.SyntaxKind` у ts-morph, грамматика css-tree, словарь Tailwind, имена тегов HTML. Наша часть — поставить каждый вид исходника к его словарю и больше ничего не придумывать (запрет списков — §1.3).

#### Одно правило на все виды

1. **Слой 1 пишется именем из словаря парсера, как написано.** Узел TypeScript — `ts.SyntaxKind`. Текст внутри узла — словарем диалекта: декларация в шаблонной строке — грамматикой css-tree, токен в `className` — словарем Tailwind, разметка — именами тегов и атрибутов.
2. **Слой 2 (L1, нормализация) считает один stateless-кодек на вид исходника**, в `@md-code/utils/normalize/` (строки 76–78 таблицы §1.2). Кодек не знает ни одного продукта; это общий слой для всех четырёх.
3. **Канонизация — две ступени, одни и те же для всех видов** (§2.5): эквивалентность даёт один узел, близость — разные узлы одного семейства.
4. **Продукт читает слой 2 через свою проекцию; слой 1 — тот, кто судит оригинал.** Любой узел нормальной формы несёт `origin` — обратную ссылку на узел слоя 1, а через него на координаты узла в файле: строка, начало и конец (§5.0 «Место наблюдения»).

**Что такое узел и что такое кусок.** Узел — узел дерева парсера: в слое 1 это узел оригинального синтаксического дерева с именем из словаря парсера (`FunctionDeclaration`, `ConditionalExpression`); в слое 2 — узел нормальной формы (`SELECT`, `BRANCH{if}`, узел `section` в `CanonicalHtmlTree`), связанный с первым через `origin`. **Кусок — каждое именованное объявление в файле, на любом уровне вложенности:** `function f`, `class A`, `interface A`, `type A`, `const X = <стрелка | функция>`, `const X = styled.<tag>\`…\``, объектный литерал с именем — хоть внутри функции, хоть внутри подфункции, хоть глобальное, хоть экспортируемое. Вложенное объявление — отдельный кусок со ссылкой на родителя (`parent_record_id`). **`kind.own` — вид самого объявления, `kind.initializer` — то, чем оно является.** Для `function f() {}`, `class A {}`, `interface A {}`, `type A = …` кусок и есть объявление: `kind.own.is` — `FunctionDeclaration`, `ClassDeclaration`, … Для `const X = …` (стрелка, функция, `styled.<tag>\`…\``, объектный литерал, `defineTheme(…)`…) кусок — **объявление переменной**: `kind.own.is = VariableDeclaration`, а то, что стоит справа, читается через `kind.initializer`: `kind.initializer.is` — вид **самого инициализатора** именем парсера (`ArrowFunction`, `ObjectLiteralExpression`, `ArrayLiteralExpression`, `CallExpression`, `Identifier`, `TaggedTemplateExpression` — так спрашивает YAML для `styled.*` и `keyframes`); `kind.initializer.origin` — **что вызвано**: для вызова — текст вызываемого как написано (`defineTheme`, `withStatuses`, `t.model`), для шаблона с тегом — текст тега (`styled.section`, `keyframes`). Так спрашивает сам `architecture.yaml`: `kind: { own: { is: { equals: VariableDeclaration } } }, kind: { initializer: { is: { … } } }` — и запись обязана отвечать на оба. Одно правило для всех кусков: `own` — всегда узел объявления, никогда его инициализатор. Узлы внутри куска (`ConditionalExpression`, `IfStatement` в теле `calcScore`) — не куски, а его тело. В `PromoBox.tsx` кусков семь: `PromoBox`, `Section`, `Title`, `Row`, `Label`, `TrackButton`, `toggle` (§4.3, `fa-workflow` стадия 3). Правило не перечисляет виды узлов: имя виду даёт парсер, а признак куска один — «именованное объявление»; списка видов в коде нет (§1.2 «Словари и нормализаторы»). **Каждое `const / let / var X = <что угодно>` — кусок**, каким бы ни был инициализатор: литерал (`const LIMIT = 10`), массив, объект, `defineTheme(…)`, `keyframes\`…\``, `createGlobalStyle\`…\``, `styled(Section)\`…\``, ссылка на имя, вычисленное значение. Фильтра «только стрелка / styled / объектный литерал» не существует: сущность куска (`constant`, `data`, `theme`, `styleBlock`, …) назначает `entities[].infer`, спрашивая `kind.initializer.is` и `kind.initializer.origin` (корневой `architecture.yaml`, сущности `constant` и `theme`); кодек даёт слою 2 такого куска то, что умеет читать его инициализатор (`styled-css.ts` — декларации; нормализатор сущности — объектный литерал; иначе — значение как написано).

#### Как нормальная форма живёт в хранилище

Сама нормальная форма **не хранится и в память целиком не грузится**. Она живёт внутри одного вызова кодека (`normalizeFile` в IndexRunner) — и до тех пор, пока её не спроецируют тапы; потом умирает. Живут её проекции. Полный путь записи:

| Этап | Что происходит | Где | Чем сжато |
| :---- | :---- | :---- | :---- |
| 1. Считать | один кодек на вид исходника приводит кусок файла к нормальной форме — **один раз**, без участия продуктов | ОЗУ воркера, на время `extract` | — |
| 2. Спроецировать | каждый активный тап берёт из **готовой** формы свою проекцию: CU — дерево и декларации, UU — мультимножества, EU — форма сущности, FA — поля записи; FA берёт ещё слой 1 (`kind`, `location`). Отношения уже посчитаны кодеком на шаге 1 — тапы их не считают | ОЗУ воркера, тот же вызов | — |
| 3. Сжать | каждая проекция кодируется `msgpackr` и сжимается встроенным `zlib.zstdCompressSync(level=1)` (`encodeBlobZstd`, Node.js v22.15+) | воркер, перед записью | `msgpackr` + `zstd` (уровень 1) |
| 4. Записать | описатель — строка `records`; сжатая проекция — строка `record_blobs`; продуктовые ключи — `postings`; отношения — `edges`, **один раз на кусок, без `namespace_id`** (пишет IndexRunner). Одна транзакция на батч, затем снимок `index.csr.bin` | `index.sqlite` + `index.csr.bin` в `node_modules/.cache/md-code/` | SQLite — как есть; снимок — TypedArray |
| 5. Загрузить в ОЗУ | Поток 2 **целиком и сразу**: `index.csr.bin` читается одним куском, TypedArray ложится поверх буфера без копирования; распаковки нет — это уже числа | главный поток, при открытии сессии | не сжат: числа 4 и 8 байт, сжимать дороже, чем читать |
| 6. Прочитать запись | Поток 1 **по одной**, и только когда её назвала маска: `readBlob(recordId)` достаёт строку, `zstd`-распаковка, `msgpackr`-декодирование | воркер матча или `runSaga`, по требованию | распаковка ~1550 МБ/с (§2.4) |

**Почему Поток 2 в памяти целиком, а Поток 1 — нет.** Индекс маленький и нужен весь: чтобы собрать маску, надо пройти срез ключа от `offsets[i]` до `offsets[i+1]` — это десятки тысяч чтений подряд, и каждое должно стоить один такт. Запись большая и нужна немногим: маска одного запроса называет малую долю записей репозитория. Держать все записи в ОЗУ — это держать распакованные тела, которые не понадобятся; читать индекс с диска — это делать запрос на каждый ключ. Поэтому индекс — один `ArrayBuffer`, записи — по одной.

**Почему сжатие не мешает.** Распаковка на шаге 6 стоит меньше, чем чтение той же строки с диска без сжатия, и происходит только для отобранных записей. Уровень 1 вместо максимума: ниже степень сжатия, но ~510 МБ/с на сжатие (оно идёт один раз на запись) и ~1550 МБ/с на распаковку (она идёт на каждый матч).

**Что меняется при правке.** Изменился файл — его форма и четыре проекции пересчитываются для этого файла, но это **не план `L1_FULL_NORMALIZE`**: хеш нормализатора не менялся, `hasDirtyFiles` даёт план `L2_REINDEX_FROM_STREAM1`, а перепарсинг грязных файлов — «не план, а вход стадии normalize» (§3.2), который выполняется на любом плане, кроме `CACHE_HIT`. Изменился YAML — форма та же, записи те же: `reindexFromStream1` читает готовые проекции из `record_blobs` и эмитит новые ключи (план `L2_REINDEX_FROM_STREAM1`), без единого парсинга (§3.2). Изменился кодек — меняется `l1_norm_hash`, и форма пересчитывается для всех файлов.

#### Что единое, что нет

| Вид исходника | Слой 1 — как написано (чей словарь) | Слой 2 — нормальная форма (кодек) | Эквивалентность → один узел | Близость → разные узлы одного семейства | CU | UU | EU | FA |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| **Вид узла TypeScript** | `ts.SyntaxKind` (ts-morph): `kind.own`, `parent`, `ancestors`, `descendants` | не канонизируется | — | — | — | — | — | читает |
| **Тело функции** | имена переменных как написаны; вид объявления — из словаря (`FunctionDeclaration`, `ArrowFunction`) | `tsFunctionIrCodec` → `CanonicalFunctionIR` | `function f(a) {…}` и `const f = (a) => {…}` → один узел, пока в теле нет `this` и `arguments`; `c ? a : b` и `if (c) x = a; else x = b;` → один узел; `while (c)` и `for (; c;)` → один узел `LOOP` | `for (init; c; step)` и `while (c)` → `LOOP{for}` и `LOOP{while}`; `switch (x)` и цепочка `if` → `BRANCH{switch}` и `BRANCH{if}` | — | читает | — | читает |
| **Сущность**: класс, интерфейс, тип, объектный литерал | имена членов и `extends` / `implements` как написаны | нормализатор сущности (`@md-code/utils/normalize/ast/`) → `CanonicalEntityShape`: свойство и метод — один член | интерфейс и класс с теми же членами → одна форма | `extends` и `implements` не отождествляются: это разные рёбра | — | — | читает | читает вид узла и тело каждого метода (строка выше) |
| **Значение в CSS** | сырой текст, диалект (`sourceDialect`, `sourceToken`) | `canonical-css.ts` → `CanonicalCssDecl` | `1em` и `16px` → `canonicalNumeric = 16`; `padding: 18px` и `p-[18px]` → одна декларация | близкие числа не отождествляются: `18px` и `14px` — разные значения | читает | — | — | читает |
| **Токен класса** | `classes[].raw` как написано | `tailwindCssCodec`, `styledCssCodec` → CSS-декларации | `p-[14px]` и `padding: 14px` → одно | токен, которого словарь не знает, остаётся токеном (`known = false`) | читает результат кодека | — | — | читает `raw`, `known` |
| **Разметка** (React) | тег и атрибуты как написаны | `reactHtmlCodec` → `CanonicalHtmlTree` | `styled.section` и `<section>` → один узел `section`; текстовые узлы отбрасываются | `div` / `main` / `section` — разные узлы одного семейства | читает | — | — | читает |

Vue, Angular и SCSS — те же строки с другим кодеком (`vueHtmlCodec`, `angularHtmlCodec`, `scssCssCodec`, §1.2); здесь не разбираются.

**Что читают продукты, одной строкой.** CU — разметка, значение в CSS, токен класса. UU — тело функции. EU — сущность. FA — всё: вид узла, тело функции, сущность, значение, токен, разметку. **Кусок читается по тому, что на нём лежит, а не по его виду.** Разметка компонента и его `className` лежат на куске-функции (`PromoBox = () => (<Section>…)` — JSX принадлежит этому куску), Tailwind-токены — на том же куске; поэтому тап CU читает и куски-функции, и styled-блоки, и значимые куски — не ради их тела, а ради того, что на них написано. Какой кусок какой тап читает, задаёт один слот каждого продукта — `<NS>_READS` в `config/schema.ts`, список **видов исходника** (`function | entity | styled | value` — имена кодеков, не `ts.SyntaxKind`): CU `[function, styled, value]`, UU `[function]`, EU `[entity]`, FA `[function, entity, styled, value]`; тап возвращает запись только для куска своего списка — одна и та же проверка во всех четырёх. FA судит оригинал целиком, остальные трое сравнивают пару в своей предметной области. Нормальная форма у каждого вида одна: CU и FA читают **одну и ту же** декларацию `padding`, UU и FA — **одно и то же** тело функции, EU и FA — **один и тот же** вид узла сущности.

#### Отношения — часть нормальной формы: какой кодек какие отношения считает

Отношение — это то, что один кусок делает с другим. Оно принадлежит нормальной форме куска, поэтому его считает **тот же кодек, что и форму**, — один раз на файл, без префикса продукта (§1.2). Отношений восемь, словарь и подвиды — в §4.3 «Отношения»; здесь — где какое отношение живёт и чем записано:

| Кодек (`@md-code/utils/normalize/`) | Отношение | Подвид | Чем записано в исходнике | Цель — как написано |
| :--- | :--- | :--- | :--- | :--- |
| `ast/` — TypeScript | `import` | — | `import { x } from "…"` | `"…"` — модуль |
| | `typeImport` | — | `import type { T } from "…"` | `"…#T"` |
| | `export` | — | `export { x } from "…"` | `"…#x"` |
| | `declare` | `extends` | `class A extends B`, `interface A extends B` | `B` |
| | `declare` | `implements` | `class A implements C` | `C` |
| | `call` | — | `f(x)`, `obj.m(x)` | `f`, `obj.m` |
| | `call` | `class` | `new ApiClient()` | `ApiClient` |
| | `read` | — | чтение чужого: `props.theme`, `imported.value` | путь |
| | `mutate` | — | запись в чужое: `props.x = 1` | путь |
| | `assign` | — | объявление куска: `const Section = …` | `Section` |
| `markup/` — React (Vue, Angular — те же отношения, другой синтаксис) | `call` | `framework` | `<ButtonComponent />` | `ButtonComponent` |
| | `read` | — | выражение в атрибуте: `onClick={toggle}` | `toggle` |
| | `assign` | — | значение атрибута: `tone="muted"` | `tone` |
| `css/` — styled-components | `call` | `styles` | `` styled.section`…` `` | `styled.section` |
| | `assign` | — | `padding: 18px` — свойству присваивается литерал | `padding` |
| | `read` | — | `${({ theme }) => theme.offsets.tagGap}` | `theme.offsets.tagGap` |
| `css/` — Tailwind | `assign` | — | `p-[14px]` → `padding: 14px` | `padding` |
| | `read` | — | `var(--token)` внутри значения | `--token` |

**Ребром становится только отношение к другому куску.** Чтение и присваивание локальных имён внутри одного тела (`result = result * 0.85`) отношением не являются — они остаются в нормальной форме тела (`CanonicalFunctionIR.assignments`) и никуда не эмитятся: на вопрос «кто использует X» они не отвечают, потому что `result` больше никто не видит.

**Цель отношения** пишется как в исходнике. В `<module>#<symbol>` её превращает канонизатор путей плагина (§1.3), и по тому, куда она разрешается, у ребра появляется вид цели: файл проекта — его канонический ключ; пакет — `node_modules/<пакет>/<подмодуль>` (именно подмодуль: `lodash/string` и `lodash` — разные цели); глобальный объект — `global#<имя>` (`Math.pow`, `window`).

#### Пример 1. Вид узла TypeScript и тело функции (`calcScore`, `duplicates.md`)

Две записи одного и того же — тернарник в A и `if / else` с промежуточной переменной в B:

```ts
// A
result = result * 0.85 + (bonus > 10 ? bonus * 1.2 : bonus * 0.8);
// B
let bonusPart;
if (bonus > 10) { bonusPart = bonus * 1.2; } else { bonusPart = bonus * 0.8; }
result = result * 0.85 + bonusPart;
```

| Шаг | A | B |
| :---- | :---- | :---- |
| Слой 1 — вид узла | `ConditionalExpression` (227) внутри `BinaryExpression`; функция — `FunctionDeclaration` (262) | `IfStatement` (245), `VariableDeclaration` (260); функция — `FunctionDeclaration` (262) |
| Слой 1 — имена | `bonus`, `result` | `bonus`, `result`, `bonusPart` |
| Ступень 1, эквивалентность | тернарник → `SELECT` | одноразовая переменная `bonusPart` подставляется, `if / else` → `SELECT` |
| Ступень 2, близость | здесь не нужна: узлы совпали точно | вся ветка у B — `BRANCH{switch}`, у A — цепочка `BRANCH{if}`: разные узлы одного семейства |
| Слой 2, нормальная форма | один узел `SELECT { when: bonus > 10, then: bonus * 1.2, else: bonus * 0.8 }` с `origin` на строку тернарника | **тот же узел**, `origin` на строку `if` |
| Проекция UU | `branches`: `cond` и `if` считаются одним словом; `assignments` без `bonusPart` | равна проекции A |
| Проекция FA | `branches`, `calls`, `returns`, `assignments` — как написано в A | те же значения |

Числа 262, 227, 245, 260 — `ts.SyntaxKind`, проверены прогоном; в записи они же — `kindCode`. Для A: `kindCode = 262`, строки 1–15. CU и EU эти записи не читают.

**Объявление — тоже форма.** `calcScore` написан как `function calcScore(…) {…}` — `FunctionDeclaration` (262); `PromoBox` — как `export const PromoBox = () => (…)` — `ArrowFunction` (219). В слое 1 это разные имена, и YAML их различает: правило баррела спрашивает `FunctionDeclaration` и `ArrowFunction` по отдельности. В слое 2 — **один узел, функция**: сигнатура одна, тело без `this` и `arguments`. Поэтому запись UU для `calcScore` и запись FA для `PromoBox` построены одной и той же нормальной формой, хотя виды узлов разные. У UU `PromoBox` match не даёт — тела, которое стоило бы сравнивать, там нет.

#### Пример 2. Сущность (`FileContext`, `duplicates.md` — блок Entity)

Один и тот же тип написан дважды: **A** — `type FileContext = { abs?: string; rel: string; …; sf?: SourceFile; … }`, **B** — `interface _B0 { rel: string }`, `_B1 extends _B0 { abs?: …; dir?: … }`, …, `type FileContext = _F<_B5>`.

| Шаг | A | B |
| :---- | :---- | :---- |
| Слой 1 — вид узла | `TypeAliasDeclaration` (265) с `TypeLiteral` (187) | `InterfaceDeclaration` (264) ×7 (`_B0`–`_B5`, `_RCBase`) и `TypeAliasDeclaration` (265) |
| Слой 1 — как написано | один литерал, все члены подряд | члены разнесены по шести интерфейсам, наследование — `extends` |
| Ступень 1, эквивалентность | литерал типа → один член на поле | цепочка `extends` разворачивается: член `_B1` — член `FileContext` |
| Слой 2, нормальная форма | `CanonicalEntityShape`: члены `abs`, `rel`, `dir`, `basename`, `sf`, `repoRoot`, `aliases`, `arch`, `entities`, `entityCtx`, `facts`, `repoFiles`, `dedupe`, `objectsFor` | **та же форма**, тот же список членов |
| Проекция EU | match по `methods`: члены совпали, порядок не важен | равна проекции A |
| Проекция FA | `kind.own = TypeAliasDeclaration`, `exports` | `kind.own` другой, `exports` тот же: `FileContext`, `ScanContext` |

Числа — `ts.SyntaxKind`, проверены прогоном: `TypeAliasDeclaration` = 265, `InterfaceDeclaration` = 264, `TypeLiteral` = 187. CU и UU эти записи не читают.

#### Пример 3. Значение в CSS и токен класса (`PromoBox`, `PromoPanel`, `duplicates.md`)

Один и тот же отступ у обёртки, написанный в двух диалектах: `padding: 18px` в `styled.section` и `p-[14px]` в `className` у `<section>`.

| Шаг | `PromoBox` (запись `Section`) | `PromoPanel` |
| :---- | :---- | :---- |
| Слой 1 — как написано | `tag: styled.section`; `pieces: [{ kind: text, text: 18px }]` | `raw: "p-[14px]"`, `known: true` |
| Слой 2, нормальная форма | `CanonicalCssDecl { prop: padding, rawText: 18px, kind: dimension, canonicalNumeric: 18, canonicalUnit: px, sourceDialect: styled-components }` | `CanonicalCssDecl { prop: padding, rawText: 14px, kind: dimension, canonicalNumeric: 14, canonicalUnit: px, sourceDialect: tailwind, sourceToken: p-[14px] }` |
| Поток 2 — ключ | `cu:styles:prop:padding` и `fa:infer:…literals.any.kind=dimension` | `cu:styles:prop:padding`; FA — `fa:infer:framework.tailwind.classes.any.known=true` |
| Проекция CU | `css_numeric`: `14 / 18 = 0.777778` (Пример 1, §5) | то же |
| Проекция FA | `literals: [{ kind: dimension, text: 18px, prop: padding }]` → ветка (d) | `classes.any.known = true` → `no-tailwind`; литералов нет |

Одинаковый ключ `cu:styles:prop:padding` у обеих записей — это и есть «font-size: ANY» из §2.4: индекс знает, что свойство есть, а точное число читает матчер из Потока 1. UU и EU эти записи не читают.

#### Пример 4. Разметка (`PromoBox`, `PromoPanel`)

Обёртка и кнопка в двух записях:

| Что написано | `PromoBox` | `PromoPanel` | Слой 2 — нормальная форма | CU | FA |
| :---- | :---- | :---- | :---- | :---- | :---- |
| обёртка | `<Section onMouseEnter={open}>` | `<section className="…" onMouseEnter={open}>` | узел `section` с атрибутом `onMouseEnter` | `cu:dom:tag:section`; behavior: `event_handler` | `jsx[].tag = Section` / `section`; `framework.handler` для `open` |
| кнопка | `<TrackButton type="button" aria-pressed={active} onClick={toggle}>` | `<button type="button" aria-pressed={active} onClick={toggle} className="…">` | узел `button`, атрибуты те же | a11y: `button_type`, `aria_attr`; behavior: `event_handler`, `prop_binding` | `jsx[].tag`, `attributes[]` как написано |
| синоним | `<b>Weekly deal</b>` | `<strong>Weekly offer</strong>` | **эквивалентность — кодек**: `reactHtmlCodec` читает нативный `b` как узел `strong` (и `i` как `em`) — один узел | `dom_tag` match, evidence 1.0 | `jsx[].tag = b` / `strong` — **разные имена в слое 1**, YAML их различает |
| контейнер | `<article class="card">` | `<div class="card">` | **близость — таблица** `utils/normalize/markup/tag-closeness.ts`: два разных узла, значение 0.7 | `article~div` — match, evidence **0.7** | `jsx[].tag = article` / `div` — разные имена; таблицу близости FA **не читает** |
| заголовок в контейнере | `<h2>Заголовок</h2>` | `<div class="card-title">Заголовок</div>` | близость: `h2` ↔ `div` — 0.2 (заголовок и контейнер далеко друг от друга) | `h2~div` — match, evidence **0.2** | `jsx[].tag = h2 / div` — разные имена |

**Эквивалентность и близость — разные ступени, и делает их разный участник.** Эквивалентность (`styled.section` ≡ `<section>`, `b` ≡ `strong`) — **кодек** нормализации: это один узел, различия в нормальной форме нет. Близость (`article` ↔ `div`, `h2` ↔ `div`) — **таблица близости** рядом с кодеком: остаются двумя узлами, а значение для матчера CU берётся из таблицы (§5.0). Поэтому «отличие `div` от `article`» есть на обоих уровнях: для FA — в слое 1 это два разных тега; для CU — два узла с evidence 0.7. UU и EU разметку не читают.

#### Как это спрашивается через `architecture.yaml`

YAML не перечисляет виды сам — он называет имена из чужого словаря, и та же `matches()` (§4.0) отвечает по записи. Правило баррела: `kind.descendants.none { is: { in: [FunctionDeclaration, ArrowFunction, …] } }` — каждое имя из `ts.SyntaxKind`; компилятор делает по ключу `fa:infer:kind.descendants.any.is=<имя>` на имя, имя есть в индексе, если хоть одна запись на него отвечает. Новое имя в YAML — новый ключ при следующем прогоне, без правки кода. То же для CSS: `literals.any.kind` спрашивает вид значения, `prop` — имя свойства из грамматики css-tree. Своего списка видов у нас нет нигде — ни в коде, ни в YAML: YAML называет, словарь знает.

## **3\. Инкрементальное обновление, версионирование хешей и изоляция пересчёта**

### **3.1. Разделение обязанностей между @md-code/eslint-plugin и продуктами**

Механизм инкрементального обновления разделён на **файловый слой L0** (общий, у плагина), **общий слой L1 (нормализация)** — один на все четыре продукта: один кодек, один вызов на файл (`IndexRunner`), один хеш **без namespace** — и **продуктовые слои L2–L4** (у каждого продукта свои; хешируются `hashConfigLayer(namespace, …)` и сравниваются с `layer\_versions` в SQLite).

| Слой | Чей | Входы хеша / проверки | При совпадении | При изменении |
| :---- | :---- | :---- | :---- | :---- |
| **L0a (содержимое файла)** | @md-code/eslint-plugin | mtime\_ms, size\_bytes \-\> content\_hash | 0 мс, файл пропускается6 | Файл попадает в dirtyFileIds |
| **L0b (экспортный граф)** | @md-code/eslint-plugin | exported\_api\_hash \+ обратные рёбра EdgeCSR | Перепарсивается только этот 1 файл6 | По EdgeCSR.revOffsets догружаются прямые импортёры и barrel-реэкспортёры (5–25 файлов)6 |
| **L1 (нормализация)** | **общий, ничей**: один кодек на вид исходника (`@md-code/utils/normalize`), один вызов на файл (`IndexRunner`) | версия кодека \+ framework \+ capabilities — одни на прогон; хеш **один на все четыре продукта**, без namespace: `hashNormalizeLayer({ normalizeVersion: 1, framework: "react", capabilities: [] })` = `10685694427722175648` | форма и отношения в кэше; на грязных файлах пересчитываются только они | `L1_FULL_NORMALIZE` у всех четырёх: кодек один раз на файл, все четыре тапа пересобирают проекции |
| **L2 (индекс Потока 2\)** | namespace (продукт) | Спецификация продуктовых ключей PostingCSR \+ df\_epoch (рёбра `EdgeCSR` общие и от продукта не зависят) | Существующие постинги и df\_rank сохраняются; дельта только при новом form\_hash6 | **0 вызовов TS\!** Вызов plugin.reindexFromStream1 по record\_blobs только для этого namespace |
| **L3 (фильтр и матчер)** | namespace (продукт) | Фильтры \+ версии матчеров \+ ignoredMembers (или ignore/where гейты FA) | Полное переиспользование match\_cache (0 вызовов Match-воркеров) | Пересчёт фильтров и матчеров только для затронутых пар данного namespace |
| **L4 (политика / веса)** | namespace (продукт) | Веса, ConfidenceConf, threshold, SCORING\_VERSION (CU/EU/UU) или политики/лимиты/действия YAML (FA) | Мгновенный возврат кэшированных verdicts\_cache | **0 вызовов TS, 0 CSR, 0 Matcher\!** Потоковый прогон Decision Maker / FA Evaluator (\~0.50 с по модели6) |

**«Нормализатор CU» не существует.** Нормализатор один — кодек в `@md-code/utils/normalize/`, его зовёт `IndexRunner` один раз на файл; у продукта — только тап-проекция готовой формы (§1.2). Поэтому `l1Normalize` — не продуктовый хеш: один на прогон, без namespace, лежит один раз в `run_meta`. Продуктовые — только `l2Index`, `l3Match`, `l4Policy`: у каждого namespace своя строка в `layer_versions`.

### **3.2. Стандартизованный формат хешей и код диспетчера слоёв**

Хеширование слоёв вынесено в @md-code/utils/hash/layer-hash.ts и использует канонический JSON (рекурсивная сортировка ключей без пробелов) \+ BLAKE2b-64 (8 байт, нативный node:crypto \-\> BigInt):

```ts
// packages/utils/hash/layer-hash.ts (100% stateless)
import { createHash } from "node:crypto";

export const canonicalJson = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
};

export const blake2b64 = (input: string): bigint =>
  createHash("blake2b512").update(input, "utf8").digest().subarray(0, 8).readBigUInt64BE(0);

/** Продуктовый слой L2–L4: у каждого namespace свой хеш. */
export const hashConfigLayer = (namespace: string, layerTag: string, payload: unknown): bigint =>
  blake2b64(`${namespace}:${layerTag}:${canonicalJson(payload)}`);

/** Общий слой L1 (нормализация): один хеш на прогон, без namespace. */
export const hashNormalizeLayer = (payload: unknown): bigint =>
  blake2b64(`l1-normalize:${canonicalJson(payload)}`);

// packages/eslint-plugin/rule/session.ts
export type InvalidationPlan = "CACHE_HIT" | "L4_POLICY_ONLY" | "L3_MATCH_AND_POLICY" | "L2_REINDEX_FROM_STREAM1" | "L1_FULL_NORMALIZE";

/** Сначала общий L1 (один на все namespace), потом план этого namespace по его L2–L4. */
export const planNamespaceInvalidation = (
  l1Changed: boolean,                    // hashNormalizeLayer(now) !== run_meta.l1_norm_hash
  prev: NamespaceLayerHashes | null,     // строка layer_versions этого namespace
  next: NamespaceLayerHashes,
  hasDirtyFiles: boolean,
): InvalidationPlan => {
  if (l1Changed || prev === null) return "L1_FULL_NORMALIZE";
  // Грязные файлы — не план, а вход этапа normalize: дельта-нормализация dirtyFileIds
  // исполняется при любом плане ниже L1. Слои сравниваются всегда, до самого глубокого
  // изменившегося, чтобы одновременная правка файла и конфигурации не теряла L3/L4.
  if (prev.l2Index !== next.l2Index) return "L2_REINDEX_FROM_STREAM1";
  if (prev.l3Match !== next.l3Match) return "L3_MATCH_AND_POLICY";
  if (prev.l4Policy !== next.l4Policy) return "L4_POLICY_ONLY";
  if (hasDirtyFiles) return "L2_REINDEX_FROM_STREAM1";
  return "CACHE_HIT";
};
```

**`l1Normalize` без namespace.** Строка — `l1-normalize:<payload>`, а не `cu:…`; продуктовые — `hashConfigLayer(namespace, …)`. Значение одно на все четыре продукта (пример — в §3.1).

**Свежесть места (`a`, `b`).** Место лежит внутри `match_blob` и живёт столько, сколько живёт матч пары. Три правила, одни для всех четырёх продуктов:

| Что изменилось | Что делает система | Что надо в коде |
| :---- | :---- | :---- |
| Исходник — строки уехали (комментарий сверху, функция перенесена) | `form_hash` считается по форме, а каждый узел формы уже несёт `origin` → хеш другой → матч пары считается заново → новые `a` / `b` | `form_hash` уже включает `origin` (ничего менять); `getMatchCache` сверяет `form_hash_a` / `form_hash_b` (сегодня хранятся, но не сверяются) |
| Веса, порог | тот же блоб, те же места — строки не менялись | ничего (`l4` не входит в ключ матча) |
| Сама форма наблюдения (появились `a` / `b`) | старый блоб без места **не читается** | `matchVersion + 1` в `config/schema.ts` всех четырёх продуктов; `decodeMatchBlob` отклоняет `match` / `mismatch` без места |

Третье правило — без него старый блоб переиспользуется молча: форма `Observation` живёт в `@md-code/utils/evidence`, а `SCORING_VERSION` входит в L4, который матчеров не вызывает (§3.1, §6 п. 7) — отчёт получил бы наблюдения без места при зелёном прогоне.

**Грязные файлы и план.** `hasDirtyFiles` проверяется **последним**: план называет самый глубокий изменившийся слой по вектору, а дельта-нормализация `dirtyFileIds` исполняется при любом плане, кроме `CACHE_HIT`. Поэтому одновременная правка файла и YAML (например, гейтов `where`) даёт `L3_MATCH_AND_POLICY`, а не `L2_REINDEX_FROM_STREAM1`, — иначе правка гейтов не подняла бы пересчёт матчеров.

### **3.3. Единый механизм против различий гранулярности: смена весов CU vs правка architecture.yaml FA**

Механизм версионирования (SharedLayerHash \+ NamespaceLayerHashes \+ planNamespaceInvalidation) **полностью единый** для всех четырёх продуктов. Разница состоит не в движке, а в том, **какие именно слои затрагивает конкретная пользовательская правка**. Смена весов в CU (framework: 0.3 \-\> 0.7, styles: 0.5 \-\> 0.1) меняет исключительно **L4**; правка architecture.yaml в FA в зависимости от содержания затрагивает один из трёх (или четырёх) уровней: только **L4** (изменение лимитов/исключений/матрицы actions), **L3+L4** (изменение ignore/where гейтов), **L2+L4** (добавление нового предикатного ключа по уже извлечённым полям — переиндексация из record\_blobs без парсинга TS) либо **L1+L2+L4** (включение ранее неактивной capability, например framework.test.runner). **L1 (нормализация) — общий слой, один на все четыре продукта**: её изменение (новая capability, новая версия кодека, смена framework) даёт `L1_FULL_NORMALIZE` каждому из четырёх; продуктовые слои L2–L4 считаются на продукт.

Механизм один: **какой слой изменился → с того слоя и вниз**. Ниже — карта, затем каждый случай отдельно.

```mermaid
flowchart TD
    EDIT["Изменение"] --> Q{"Какой слой изменился"}
    Q -->|"L1 (нормализация)"| P1["L1_FULL_NORMALIZE"]
    Q -->|"L2 index"| P2["L2_REINDEX_FROM_STREAM1"]
    Q -->|"L3 filter и matcher"| P3["L3_MATCH_AND_POLICY"]
    Q -->|"L4 политика"| P4["L4_POLICY_ONLY"]
    Q -->|"ничего"| P0["CACHE_HIT"]
```

**Случай 1. CU: смена весов** (`framework 0.3 → 0.7`, `styles 0.5 → 0.1`).

| Слой | Что произошло |
| :---- | :---- |
| L1, L2, L3 | не изменились — записи, индекс и match те же |
| L4 | изменился: веса — это политика |

**Пересчитывается:** только решение, по готовым match из `match_cache`. **Не тронуто:** ни одного вызова TS, CSR и матчеров. **Почему так можно:** каждая категория считает свой балл без зависимости от весов других категорий — веса применяются в самом конце (математика ниже).

```mermaid
flowchart LR
    W["веса изменились"] --> L4["L4_POLICY_ONLY"]
    L4 --> D["decide по match_cache"]
```

**Случай 2. FA 4a: лимиты, исключения, `actions`** (например, `maxFileLines: 200 → 250`).

**Пересчитывается:** переоценка правил поверх готового индекса (`PostingCSR` + `EdgeCSR`). **Не тронуто:** записи и ключи — правило спрашивает то же, только с другим порогом. Это правка политики, а не данных.

```mermaid
flowchart LR
    A["порог в YAML"] --> L4["L4_POLICY_ONLY"]
    L4 --> R["правила поверх PostingCSR + EdgeCSR"]
```

**Случай 3. FA 4b: новый ключ по уже прочитанным полям** (например, `comment: { isNull: true }`).

| Слой | Что произошло |
| :---- | :---- |
| L1 | не изменился: поле `comment` запись уже несёт |
| L2 | изменился: появился новый ключ `fa:infer:…comment=null` |
| L4 | изменился: правило другое |

**Пересчитывается:** индекс — но **без единого парсинга TS**: `reindexFromStream1` читает готовые записи из `record_blobs` и эмитит новый ключ. **Не тронуто:** CU, UU, EU — пересчёт только для namespace `fa`.

```mermaid
flowchart LR
    K["новый ключ в YAML"] --> L2["L2_REINDEX_FROM_STREAM1"]
    L2 --> R["reindexFromStream1 по record_blobs"]
    R --> N["новый ключ в PostingCSR"]
```

**Случай 4. FA 4c: новая capability** (например, включён ридер тестов `framework.test.runner`).

| Слой | Что произошло |
| :---- | :---- |
| L1 | изменился: запись должна нести поле, которого раньше не было |
| L2 | изменился: из нового поля рождаются ключи |
| L4 | изменился: правило другое |

**Пересчитывается:** **L1 (нормализация) — общий слой**: кодек один раз на файл даёт форму и отношения, и в том же проходе **все четыре тапа** пересобирают свои проекции. `l1Normalize` один на всех, поэтому `L1_FULL_NORMALIZE` — для всех четырёх namespace; поверх этого у FA меняются `l2Index` и `l4Policy`, и его L2/L4 пересчитываются. Общие отношения при этом не дублируются: их и была одна копия, она и осталась.

```mermaid
flowchart LR
    C["новая capability"] --> L1["L1_FULL_NORMALIZE — общий, все четыре продукта"]
    L1 --> N["форма и отношения пересчитаны кодеком один раз"]
    N --> T["все четыре тапа пересобирают проекции"]
```

Локализацию изменений показывает вектор: меняется только тот слой, которого коснулась правка. Строки, которые хешируются, — вот они (пример значения — в §3.1: `l1Normalize` = `10685694427722175648`):

| Сценарий изменения | l1Normalize (общий) | l2Index | l3Match | l4Policy | Запускаемые стадии |
| :---- | :---- | :---- | :---- | :---- | :---- |
| **CU (база):** `styles=0.50, fw=0.30` | версия кодека + framework + capabilities — один на всех | спецификация ключей + `df_epoch` | фильтры + версии матчеров | веса, `ConfidenceConf`, `threshold` | Полный прогон |
| **CU (смена весов):** `styles=0.10, fw=0.70` | совпал | совпал | совпал | **изменился** — только веса | **Только L4:** `decide(newCfg, cachedObs)` — 0 вызовов TS, CSR, матчеров |
| **FA (база):** `architecture.yaml` v1 | тот же общий | ключи предикатов | версии эвалуатора + гейты | лимиты, `actions` | Полный прогон |
| **FA 4a (политика):** `maxFileLines: 200 → 250` | совпал | совпал | *(без изменений)* | **изменился** | **Только L4:** переоценка поверх `PostingCSR` + `EdgeCSR` |
| **FA 4b (новый ключ):** `comment: { isNull: true }` | совпал | **изменился** — новый ключ | *(без изменений)* | **изменился** | **L2 + L4** (0 TS-парсов): доиндексация из `record_blobs` |
| **FA 4c (новая capability):** `test.runner` | **изменился** — общая L1 | **изменился** | *(без изменений)* | **изменился** | **L1 — общий:** `L1_FULL_NORMALIZE` у всех четырёх; L2 и L4 — у `fa` |

**Математика L4-пересчёта при смене весов в CU:** в движке packages/utils/evidence/scoring/category.ts каждая категория ![][image2] вычисляет свой демпфированный балл ![][image3] строго из собственных match, без зависимости от весов других категорий и без ренормализации пустых категорий1:

![][image4]  
![][image5]  
Поэтому при изменении только весов категорий ![][image6] все ![][image3] остаются инвариантными, и новый итоговый балл вычисляется линейным сдвигом:

![][image7]  
При изменении ConfidenceConf (alpha, beta, m, penaltyExponent, decay) или ruleWeights Decision Maker заново применяет decide(newConfig, cachedObs) к потоковому курсору по `match_cache` — для 280 000 пар это занимает ориентировочно \~0.50 с с нулём вызовов Matcher и ts-morph6.

**Изоляция поверх общих файлов кэша** гарантируется четырьмя инвариантами: каждый составной первичный ключ в records, posting\_dict, postings, match\_cache и verdicts\_cache начинается с namespace\_id (**`edges` — исключение: рёбра общие и ключа namespace не имеют**); каждая хешируемая строка Потока 2 **продукта** имеет префикс пространства имён (cu:, uu:, eu:, fa:) — общие данные префикса не имеют, иначе они перестали бы быть общими; Epoch-Pinned DF-Rank ведёт независимый df\_epoch для каждого namespace\_id; при пересборке index.csr.bin изменяются только строки затронутого namespace\_id, а записи остальных правил остаются нетронутыми — `edges` пересобирается по мере изменения отношений, как общая структура.

## **4\. Динамическая компиляция architecture.yaml в контур FA**

`architecture.yaml` читает **один компилятор запросов** — `packages/follow-architecture/config/yaml-compiler.ts`. В YAML четыре места содержат запросы, и все они написаны одним языком: `entities[].infer`, `rules[].where`, `rules[].infer`, `actions[].where` (в корневом `architecture.yaml`: `where:` — 217 раз в `entities` и 11 в `rules`, `infer:` — 27 и 21). Список элементов — **или**; ключи внутри одного объекта — **и**. Поэтому компилятор один, а не «гейты отдельно, предикаты отдельно»: `where: [{ entity: atom }, { entity: molecule }]` и `kind: { descendants: { any: { is: { equals: JSDoc } } } }` — запросы одного языка, и исполняет их одна функция.

Компилятор превращает YAML в стандартный артефакт, структурно тождественный CU, UU и EU: таблицу алиасов для PathCanonicalizer, множество capabilities для NormalizerTap, спецификацию динамических ключей PostingCSR и остаточные проверки (та же функция запросов, исполненная по записи), плюс закрытое дерево `nodes` и матрицу `actions`.

Компилятор работает в три шага: читает YAML и обходит **все** запросы → расщепляет каждый на индексную и остаточную часть → собирает артефакт.

**Шаг 1. Один обход всех запросов.** Из YAML берутся `aliases` (для канонизации путей — до любого чтения ФС) и обходятся **все четыре места с запросами**: `entities[].infer`, `rules[].where`, `rules[].infer`, `actions[].where`. По встреченным полям определяется, какие readers нужны (`capabilities`): например, запрос к `framework.css.templates` включает ридер стилей.

```mermaid
flowchart TB
    YAML["architecture.yaml"] --> PARSE["YAML Parse + Strict Schema"]
    PARSE --> AL["aliases → PathCanonicalizer"]
    PARSE --> WALK["обход всех запросов"]
    WALK --> CAPS["capabilities → NormalizerTap"]
```

**Шаг 2. Расщепление запросов (Index Pushdown).** Каждый запрос делится на две части. **Индексная** — то, что отвечается по ключу (`equals`, `in`, `isNull`, `isSet`, `length > 0`): превращается в ключ `fa:infer:<путь>=<значение>` и маску BitSet. **Остаточная** — то, чему нужны сами строки (`notIn`, `matches`, `$var`, `where/filter/by`): остаётся той же функцией `matches()` и исполняется по записи, но только для записей, которые назвала маска.

```mermaid
flowchart TB
    WALK["запросы"] --> SPLIT{"Index Pushdown"}
    SPLIT -->|"equals, in, isNull, isSet, length > 0"| DYN["ключи fa:infer:* → PostingCSR"]
    SPLIT -->|"notIn, matches, $var, where/filter/by"| RES["matches() по записи"]
```

**Шаг 3. Артефакт.** `nodes` собираются в закрытое префиксное дерево путей, `actions` — в битовую матрицу операций языка (поверх общего `EdgeCSR`). Всё вместе — `CompiledFaPlan`: то, чем продукт FA подключается к плагину как любой другой продукт.

```mermaid
flowchart TB
    PARSE["YAML"] --> NODES["nodes → Closed Path Trie"]
    PARSE --> ACT["actions → BitMatrix"]
    DYN["ключи"] --> PLAN["CompiledFaPlan"]
    RES["остаточные проверки"] --> PLAN
    NODES --> PLAN
    ACT --> PLAN
```

### **4.0. Один компилятор запросов: `where`, `infer`, `when` — один язык, одна функция**

Запрос в YAML — объект. Его читает **единственная** функция `matches()` из `packages/follow-architecture/matcher/` (§1.2: в FA `matcher/*.ts` — скомпилированный эвалуатор правил и матрицы `actions`) — «The single generic filter engine. Every `when` / `where` / classification filter in the plugin is evaluated against a record». Её вызывают все четыре места:

| Место в YAML | Кто вызывает `matches()` |
| :---- | :---- |
| `entities[].infer` — классификация сущностей | `filter/` FA (стадия 3) — по порядку YAML, первый match побеждает |
| `rules[].infer` — по файлу и по каждому куску | `matcher/` FA (стадия 4) |
| `rules[].when` | `matcher/` FA (стадия 4) — гейт |
| `where` / `ignore` (записи-фильтры) | `filter/` FA (стадия 3) — всегда по записи файла |
| `nodes[].query` — дети узлов | `config/yaml-compiler.ts` — закрытое дерево `nodes` |

**Ничего нового в языке запросов нет.** Индекс (§4.1) не заменяет `matches()`, а стоит **перед** ним: часть запроса, отвечаемая по ключу (`equals`, `in`, `isNull`, `isSet`, `length > 0`), превращается компилятором в маску BitSet по `PostingCSR`; остаток исполняет тот же `matches()` по записи, но только для записей, которые назвала маска.

**Данные, к которым стоят запросы, — существующие записи.** Запись FA (`stream1Form`) — это проекция нормальной формы (§2.6), взятая под вопросы YAML, плюс слой 1 — «как написано». Слой 1 для записи FA считает **тап продукта** `normalize/tap.ts` (`packages/follow-architecture`) — он один читает оригинальное дерево (`ts.SyntaxKind`, `getParent()`, `getDescendants()`); второй реализации чтения `kind` не появляется. Проекция сжимается (`msgpackr` + `zstd`) и лежит в `record_blobs` под `namespace_id` продукта `fa`. В частности, слой 1:

| Поле записи | Где уже посчитано | Что в нём |
| :---- | :---- | :---- |
| `kind.own`, `kind.parent` | `normalize/tap.ts`, `kindFact()` | вид узла и его родителя, `{ is, name, line }` |
| `kind.ancestors` | `normalize/tap.ts`, `ancestorsOf()` — подъём по `getParent()` до 8 уровней, ближайший первым | всё, что выше узла |
| `kind.descendants` | `normalize/tap.ts`, `descendantsOf()` — `getDescendants()` без `SyntaxList` и знаков препинания; JSDoc добавлен явно (`docsOf` — для стрелки документ лежит на `VariableStatement`) | всё, что ниже узла, плоско, с `depth` |
| `kind` файла | `normalize/tap.ts` — `kind: { own: descriptor(sf), descendants: descendantsOf(sf) }` | узлы всего файла; так читается баррел |
| `kind.chain` | `normalize/tap.ts` — отдельный проход после сбора | имена звеньев — вызовы **и** рендеры компонентов, снаружи внутрь, начиная с имени куска |

`is` — имя вида узла строкой (`getKindName()`: `"FunctionDeclaration"`, `"JSDoc"`), сравнение — строгое равенство.

**`kind` — не отдельный механизм. Это та же единая реализация, что и `where`, и переиспользовать надо именно её.**

| Что | Единственная реализация | Правило |
| :---- | :---- | :---- |
| Чтение `kind.own` / `parent` / `ancestors` / `descendants` / `chain` | **`matches()`** — та же функция, что читает `where`, `infer`, `when` | второй реализации чтения `kind` не существует; запрос `kind: { descendants: { any: { is: { equals: JSDoc } } } }` исполняется ею же |
| Вычисление полей `kind` | **тап продукта** `normalize/tap.ts` (`packages/follow-architecture`): `kindFact()` по узлу оригинального дерева, поля файла и `chain` — тем же тапом одним проходом | второй источник запрещён: ни ридер, ни матчер не считает `descendants` / `ancestors` заново — все читают готовое поле записи |
| Запись полей в `record_blobs` | тот же `stream1Form`, что у остальных полей записи | отдельной таблицы, отдельного индекса или отдельного кэша для `kind` нет; индексные ключи `fa:infer:kind.<…>=<…>` собирает тот же компилятор (§4.0 выше) |

То же самое верно для **всех** полей записи: `calls`, `returns`, `branches`, `assignments`, `location`, `framework.*` — считает одно место, читает `matches()`. «Пачка реализаций» для одного поля — дефект, а не вариант.

**Состав полей записи FA — это те пути, о которых спрашивает `architecture.yaml`, и никакие другие.** Тап FA проектирует нормальную форму под имена запросов; поле, которого YAML не спрашивает, в записи не появляется, а путь, который YAML спрашивает, обязан быть в записи — иначе запрос молчит (маска пуста) и правило никогда не сработает. Имена полей — из таблицы «Что из исходника куда попадает» (`fa-workflow.md` §1.1), и они совпадают с путями запросов корневого YAML: `kind` (`own`, `parent`, `ancestors`, `descendants`, `initializer.is`, `initializer.origin`, `chain`), `location` (`fileName`, `path`, `piece`, `segments`, `siblings`, `files`), `framework` (`component`, `css.templates`, `jsx`, `links`, `props`, `forwarded`, `tailwind.classes`), `imports`, `exports`, `exported`, `calls`, `returns`, `branches`, `assignments`, `declarations`, `mutable`, `references.usedIn`, `lines`, `name`. Вложенные списки ходят под своими путями: декларации — `framework.css.templates[].declarations[].literals[]`, токены класса — `framework.tailwind.classes[]` (`raw`, `known`). Плоских копий (`jsx`, `literals`, `classes`, `templates` на верхнем уровне) запись не держит — одна величина, один путь.

### **4.1. Язык предикатов architecture.yaml и правило Index Pushdown**

В architecture.md задействованы 20 операторов: логические (and, or, not), кванторы по коллекциям (any, none, where: { filter, by }, at: { index }), операторы сравнения (equals, in, notIn, matches, startsWith, endsWith, contains, gt, gte, isSet, isNull, is), проверка контекстного доступа scopeAccess и перекрёстные \$var\-ссылки на поля текущей записи ("\$framework.props.length", "\$location.fileName", "\$location.words")5. Записи файла в запросах называются `fileEntities`; иных имён для них в исполняемом движке нет4.

Расщепление **Index Pushdown** делит каждую ветку infer на индексную часть (вычисляемую побитовыми операциями над PostingCSR) и остаточную часть (исполняемую на распакованном Потоке 1 только для единиц в результирующем BitSet):

| Оператор YAML infer | Режим компиляции | Исполнение в рантайме FA |
| :---- | :---- | :---- |
| path: { equals: V } (не \$var) | PostingCSR (EXACT) | Один бинпоиск по fa:infer:\<path\>=\<V\> \-\> BitSet |
| path: { in: \[V1, ..., Vk\] } | PostingCSR (UNION) | Побитовое OR по k ключам fa:infer:\<path\>=\<Vi\> |
| path.length: { gt: 0 } | PostingCSR (NONEMPTY) | Бинпоиск по fa:infer:\<path\>.length\>0 |
| path: { isNull / isSet } | PostingCSR (EXACT) | Бинпоиск по fa:infer:\<path\>=null\|nonnull\|set\|unset |
| and / or / верхнеуровневый not | BitSet алгебра | AND / OR / scopeMask ANDNOT mask в L1-кэше (\< 5 мкс) |
| notIn, matches, startsWith, endsWith, contains, gt: N \> 0, gte, вложенный not, \$var, where/filter/by | ResidualClosure | Проверка точных данных Потока 1 (record\_blobs) только для записей, прошедших BitSet |

### **4.2. Код компилятора и компиляция правил proper-values и no-tailwind**

```ts
// packages/follow-architecture/config/yaml-compiler.ts
import { blake2b64 } from "@md-code/utils/hash";

export type CapabilityId =
  | "ts.astDeclarations"
  | "ts.moduleGraph"
  | "framework.componentGraph"
  | "css.templates"
  | "css.literals"
  | "css.themeResolution"
  | "css.grammarValidation"
  | "css.tailwind"
  | "test.runner";

export interface DynamicIndexKeySpec {
  readonly keyString: string;
  readonly keyHash: bigint;
  readonly mode: "EXACT" | "UNION" | "NONEMPTY";
  readonly path: readonly string[];
  readonly expectedValue: unknown;
}

const LEAF_OPS = new Set([
  "equals", "in", "notIn", "matches", "startsWith", "endsWith",
  "contains", "gt", "gte", "isSet", "isNull", "not",
]);

export const compileInferBranch = (
  inferAst: Record<string, unknown>,
  capabilities: Set<CapabilityId>,
): {
  readonly indexKeys: DynamicIndexKeySpec[];
  readonly residuals: Array<{ readonly path: string; readonly op: string; readonly arg: unknown }>;
} => {
  const indexKeys: DynamicIndexKeySpec[] = [];
  const seenKeys = new Set<string>();
  const residuals: Array<{ path: string; op: string; arg: unknown }> = [];

  const detectCapabilities = (path: readonly string[]) => {
    const joined = path.join(".");
    if (joined.includes("framework.css.templates")) capabilities.add("css.templates");
    if (path.includes("resolution")) {
      capabilities.add("css.themeResolution");
      capabilities.add("css.grammarValidation");
    }
    if (path.includes("literals")) capabilities.add("css.literals");
    if (joined.includes("framework.tailwind")) capabilities.add("css.tailwind");
    if (joined.includes("framework.test")) capabilities.add("test.runner");
    if (["framework.component", "framework.jsx", "framework.links", "framework.props", "framework.forwarded"].some((p) => joined.includes(p))) {
      capabilities.add("framework.componentGraph");
    }
    if (path.includes("imports") || path.includes("exports")) capabilities.add("ts.moduleGraph");
    if (path.some((p) => p === "kind" || p === "calls" || p === "mutable")) capabilities.add("ts.astDeclarations");
  };

  const pushKey = (keyString: string, mode: DynamicIndexKeySpec["mode"], path: readonly string[], expectedValue: unknown) => {
    if (seenKeys.has(keyString)) return;
    seenKeys.add(keyString);
    indexKeys.push({ keyString, keyHash: blake2b64(keyString), mode, path: [...path], expectedValue });
  };

  const walk = (node: unknown, path: readonly string[]) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    for (const [rawK, v] of Object.entries(node as Record<string, unknown>)) {
      if (rawK === "and" || rawK === "or" || rawK === "not") {
        if (Array.isArray(v)) v.forEach((sub) => walk(sub, path));
        else walk(v, path);
        continue;
      }
      if (rawK === "any" || rawK === "none") {
        walk(v, [...path, rawK]);
        continue;
      }
      if (rawK === "where" && v && typeof v === "object") {
        const w = v as Record<string, unknown>;
        if (w.filter) walk(w.filter, [...path, "where"]);
        if (w.by) walk(w.by, [...path, "by"]);
        continue;
      }
      const full = [...path, rawK];
      detectCapabilities(full);
      const dot = full.join(".");

      if (v && typeof v === "object" && !Array.isArray(v)) {
        const obj = v as Record<string, unknown>;
        if (Object.keys(obj).some((o) => LEAF_OPS.has(o))) {
          if ("equals" in obj && !(typeof obj.equals === "string" && obj.equals.startsWith("$"))) {
            pushKey(`fa:infer:${dot}=${String(obj.equals).toLowerCase()}`, "EXACT", full, obj.equals);
          } else if ("in" in obj && Array.isArray(obj.in)) {
            for (const val of obj.in) pushKey(`fa:infer:${dot}=${String(val)}`, "UNION", full, val);
          } else if ("gt" in obj && obj.gt === 0 && rawK === "length") {
            pushKey(`fa:infer:${dot}>0`, "NONEMPTY", full, 0);
          } else if ("isNull" in obj) {
            pushKey(`fa:infer:${dot}=${obj.isNull ? "null" : "nonnull"}`, "EXACT", full, obj.isNull);
          } else if ("isSet" in obj) {
            pushKey(`fa:infer:${dot}=${obj.isSet ? "set" : "unset"}`, "EXACT", full, obj.isSet);
          }
          for (const rop of ["notIn", "matches", "startsWith", "endsWith", "contains", "not", "gt", "gte"]) {
            if (rop in obj && !(rop === "gt" && obj[rop] === 0 && rawK === "length")) {
              residuals.push({ path: dot, op: rop, arg: obj[rop] });
            }
          }
          if ("equals" in obj && typeof obj.equals === "string" && obj.equals.startsWith("$")) {
            residuals.push({ path: dot, op: "equals", arg: obj.equals });
          }
          continue;
        }
      }
      walk(v, full);
    }
  };

  walk(inferAst, []);
  return { indexKeys, residuals };
};
```

Артефакты компиляции ключевых стилевых и структурных правил — без единой захардкоженной ветки по ID правила. Ключи показаны **строками**: их хеширует `blake2b64`, и строку можно проверить, а число в тексте — нет.

| Ветка правила из `architecture.yaml` | Подключённые capabilities | Сгенерированные ключи (`fa:infer:*`) | Остаточные проверки по Потоку 1 |
| :---- | :---- | :---- | :---- |
| **proper-values (a)** — невалидное значение провайдера | css.templates, css.themeResolution, css.grammarValidation (css-tree) | `[EXACT]` `…resolution.resolvedValues.any.valid=false` | нет |
| **proper-values (b)** — отсутствующий путь в теме | css.templates, css.themeResolution, css.grammarValidation | `[EXACT]` `…resolution.unresolved.any.kind=absent` | нет |
| **proper-values (c)** — неразрешимый `var()` / `calc()` | css.templates, css.themeResolution, css.grammarValidation | `ANDNOT` над `…unresolved.length>0` минус `…kind=absent` | `kind: { not: { equals: "absent" } }` |
| **proper-values (d)** — сырые литералы `18px`, `#f0f0f0`, `0.85` | css.templates, css.literals | `[UNION]` 4 ключа `…literals.any.kind={dimension,hash,number,percentage}` | `text notIn ["0","1px","100%",…]`, `prop notIn ["transition","flex",…]` |
| **proper-values (e)** — арифметика над темой `theme.x + 1` | css.templates, ts.astDeclarations | `[EXACT]` `…declarations.any.pieces.where.kind=expr` | `text matches "*theme.*"` и арифметика |
| **no-tailwind** — запрет утилитарных классов | css.tailwind | `[EXACT]` `fa:infer:framework.tailwind.classes.any.known=true` | нет (Поток 1 читается только для подстановки `{classes}`) |
| **one-responsibility** — стили и компонент в одном файле | css.templates, framework.componentGraph | `[AND]` `fileEntities.any.framework.css.templates.length>0` и `…component=true` | нет (пересечение двух BitSet) |
| **proper-naming** — цвет поверхности на глифах | css.templates (+ провайдер темы через `when`) | `[UNION]` `…declarations.any.prop={color,fill,stroke}` | `rule not matches "*:*"`, `reads contains "theme.colors."` и `not endsWith "Content"` |

### **4.3. Классификация entities, закрытое дерево nodes, отношения и матрица actions**

Классификация 27 сущностей entities из `architecture.yaml` выполняется строго в порядке объявления в YAML (barrel \-\> testCode \-\> entry \-\> themeProvider \-\> section \-\> molecule \-\> atom \-\> apiRequest \-\> theme \-\> \[10 таблиц токенов\] \-\> handler \-\> state \-\> styleBlock \-\> pureFunction \-\> class \-\> data \-\> sharedTypes \-\> constant)5. Компилятор поддерживает один вектор assigned \= new BitSet(N) и на каждом шаге вычисляет matched \= evalEntity(e) ANDNOT assigned, обновляя assigned \|= matched и добавляя производный ключ fa:entity:\<slug\> в PostingCSR. Благодаря вычитанию assigned секция никогда не классифицируется повторно как molecule или atom, а handler с useState не перехватывается pureFunction5.

Секция nodes компилируется в закрытое префиксное дерево путей с поддержкой литералов, глобов \*.d.ts, кейс-шаблонов {PascalCase} / {kebab-case} и wildcard \*; валидация каждого канонического пути файла и допустимых в узле entity выполняется за O(depth). Проверка ссылок — один линейный проход по `EdgeCSR`: по каждому ребру берётся строка сущности-источника (слой 2 строки матрицы — `entities[].slug`) и **столбец = отношение ребра из восьми** (`import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`; форма ниже), и проверяется `scopeAccess`. Наконец, для правил с `resolution` и `when: { entity: { theme: { length: { gt: 0 } } } }` компилятор лениво выбирает из PostingCSR только записи `fa:entity:theme`, разрешает пути токенов и проверяет итоговый CSS через `csstree.lexer.matchProperty(prop, valueAst)`, с защитным разбиением многослойных значений по верхнеуровневым запятым, обходящим жёсткий лимит в 15 000 итераций бэктрекинга в css-tree 3.1.0 (\#351)10.

#### Полная форма `architecture.yaml`: четыре секции

`architecture.yaml` — один и тот же контракт для любого проекта (в репозитории их два: корневой и `apps/md-prettify/architecture.yaml`), и форма у них одна. Компилятор читает четыре секции; каждой соответствует свой артефакт и свой слой хеша:

| Секция | Что в ней | Во что компилируется | Слой |
| :---- | :---- | :---- | :---- |
| `aliases` | имя, которое код импортирует, → канонический путь | карта алиасов для `PathCanonicalizer` (§1.3) | L1 |
| `entities` | `slug`, `infer`, `actions`, `report` | классификатор (по порядку, первый match), ключи `fa:entity:<slug>`, битовая матрица `actions` | L1 — `infer` (capabilities); L2 — ключи предикатов; L4 — матрица `actions` |
| `nodes` | дерево мест: `slug`, `name`, `parent`, `entity`, `children`, `required` | закрытое префиксное дерево путей | L1 |
| `rules` | `id`, `where`, `ignore`, `infer`, `when`, `dedupeBy`, `report` | гейты (маски BitSet), остаточные проверки, политика правила | L3 — `where` / `ignore`; L4 — лимиты в `infer`, `dedupeBy`, `report` |

Ничего, кроме этих четырёх секций, в файле нет; чего в них нет — того нет и в артефакте (закрытый мир).

#### Отношения: один словарь для всего языка

Кусок кода — что угодно: функция, класс, тип, объектный литерал, React-компонент, Vue- или Angular-шаблон, константа, styled-блок. Всё, что один кусок делает с другим, называется **отношением**. Отношений восемь. Это **стандартные операции языка** — они уже происходят в коде, вопрос только в том, как они названы; продукты не могут их «не использовать»: фильтр CU `same-import` читает `call`, фильтр EU `inheritance` — `declare`, фильтр UU `shared-usages` — `import`, `kind.chain` — `call`, L0b — обратные `import`.

| Отношение | Что делает кусок | Подвид | Цель (`target_symbol`) | Кто читает |
| :---- | :---- | :---- | :---- | :---- |
| `import` | импортирует значение | — | `<module>` | UU (`shared-usages`), FA, L0b |
| `typeImport` | импортирует только тип | — | `<module>`, `<module>#<Type>` | FA |
| `export` | реэкспортирует чужое | — | `<module>#<symbol>` | FA |
| `declare` | объявляет: в месте, наследником, реализацией | `extends` (наследует), `implements` (реализует), без подвида — объявлен в месте | `<module>#<Base>` | EU (`inheritance`), FA |
| `call` | вызывает | — (функция, метод); `class` (`new X()`); `framework` (`<X />`); `styles` (`` styled.x`…` ``) | `<module>#<symbol>` | CU (`same-import`), UU (`kind.chain`), FA |
| `read` | читает чужое значение — каким путём, говорит `scopeAccess` | — | `<module>#<symbol>` | FA |
| `mutate` | пишет в чужое состояние | — | `<module>#<symbol>` | FA |
| `assign` | присваивает | — | `<module>#<symbol>` | FA |

Имена — словарь языка, как имена операторов §4.1: код не держит его перечнем, а **своих имён рёбер у продуктов нет**. `PromoBox → Badge` — не «рендер», а `call` с подвидом `framework`: компонент вызывает компонент. `calcScore → Math.sqrt` — `call` без подвида. `new ApiClient()` — `call` с подвидом `class`. `PaymentGatewayError extends Error` — `declare` с подвидом `extends`; `implements ApiErrorShape` — `declare` с подвидом `implements`. Vue и Angular, когда подключатся, пользуются теми же `call` и `typeImport` — подвид `framework` один, а какой фреймворк, знает конфиг продукта (`config/framework.ts`).

**Как отличить `const A`, `class A extends B` и `interface A`.** Это знает парсер, а не мы: вид объявления — слой 1, имя из `ts.SyntaxKind` (`VariableDeclaration`, `ClassDeclaration`, `InterfaceDeclaration`, `TypeAliasDeclaration`), и YAML уже различает их в `infer` (`data`, `class`, `sharedTypes`). Отношение `declare` добавляет к этому только одно: **к чему** объявление относится — наследует, реализует или просто стоит в месте.

**Где какое отношение живёт** — таблица по кодекам в §2.6 «Отношения — часть нормальной формы»: какой кодек в `@md-code/utils/normalize/` (`ast/`, `markup/`, `css/`) какое отношение считает и из какого синтаксиса. То же отношение в любом языке: `` styled.section`…` `` — `call` с подвидом `styles`; `padding: 18px` в styled-блоке и `p-[14px]` в Tailwind — `assign` (свойству присваивается значение); `${({ theme }) => theme.offsets.tagGap}` и `var(--token)` — `read`. **`declare` в CSS — только «объявлен блок»** (`.cls { … }`), а не присвоение значения.

**Ребром становится только отношение к другому куску.** Локальные чтения и присваивания внутри одного тела остаются в нормальной формы тела (§2.6).

**Где хранится.** Таблица `edges` (§2.1) — одна на все четыре продукта, **без `namespace_id`**: `edge_kind` — отношение числом (как `kindCode` — вид узла числом), `subkind` — подвид, `flags` — уточнение (`typeOnly` у `import`, путь `scopeAccess` у `read`). Цель ребра бывает трёх видов: файл проекта (канонический ключ), пакет — `node_modules/<пакет>/<подмодуль>`, глобальный объект — `global#<имя>`. Для последних двух `dst_file_id` пуст.

**Кто строит.** Отношения считает кодек на **L1 (нормализация)** — **один раз на кусок**, вместе с его нормальной формой (§2.3, §2.6). IndexRunner пишет их в базу; тапы их не видят и не возвращают; под другой продукт ребро не копируется. **Кто читает** — все, каждый своё: CU по `call` узнаёт общий рендер (`same-import`), EU по `declare` — общее наследование (`eu/filter/inheritance`), UU по `import` — общий импорт (`shared-usages`) и по `call` — цепочку (`kind.chain`), FA — все отношения по матрице `actions`, L0b — импортёров по обратным рёбрам.

**Два слоя строки матрицы.** Матрицу читают по строке того, кто действует, и строка бывает двух видов:

| Слой | Строка матрицы | Откуда берётся | Кто так спрашивает |
| :---- | :---- | :---- | :---- |
| **1. Вид куска** | имя вида **в словаре самого куска** (§1.2 «Словари и нормализаторы»): для TypeScript — `ts.SyntaxKind`, для CSS — `prop` и вид значения из грамматики css-tree, для Tailwind — `raw` и `known` | слой 1 записи | CU, EU, UU: им важно, *что* перед ними, а не какую роль назначил проект |
| **2. Сущность** | `barrel`, `atom`, `molecule`, `class`, `sharedTypes`, `styleBlock`, `theme`… — `entities[].slug` | классификация по YAML (§4.3 выше) | FA: он судит роли проекта |

Слои связаны: сущность присваивается куску **по его виду** (`kind.own` — первое, о чём спрашивает `infer`), поэтому строка слоя 2 всегда стоит на строке слоя 1. Отношения — одни для TypeScript, CSS и Tailwind; разное только то, по какой строке матрицу читают.

#### Матрица `actions`: полная форма

`actions` живёт **внутри сущности** (`entities[].actions`) и перечисляет **операции языка, которые возможны над сущностью**. Это не «разрешено / запрещено»: операции происходят в коде независимо от YAML. Матрица описывает, **над какими сущностями и в каких местах** каждая операция у данной сущности есть; FA затем сверяет с ней то, что написано в коде, — и разница становится диагностикой. Строка — сущность, столбец — отношение, клетка — над чем операция есть.

```yaml
# entities[].<slug>.actions — одна клетка матрицы
actions:
  <relation>:                    # столбец матрицы: import | typeImport | export | declare | call | read | mutate | assign
    where:                       # над чем операция есть: сущность-цель или место-цель
      - { entity: <slug> }       # сущность-цель
      - { node: <slug> }         # место-цель
    scopeAccess:                 # только у read: каким путём чтение происходит
      - { scope: function | object, type?: <type>, entity?: [<slug>…], segments: [<name>…] }
```

**Столбцов восемь**, и в обоих `architecture.yaml` они одни и те же — те же восемь отношений. Имена — словарь языка; код не держит их перечнем, компилятор берёт их из YAML (§1.3). Клетка, которой у сущности нет, означает «этой операции над сущностью нет»: в `apps/md-prettify/architecture.yaml` у `action` нет `mutate` и `read` — действие `action` не меняет и не читает чужое.

**Подвиды в матрице.** Подвид уточняет столбец, не добавляя отношения: у `declare` — `extends`, `implements` и «объявлен в месте»; у `call` — без подвида (функция, метод), `class`, `framework`, `styles`. Текущие файлы `architecture.yaml` подвидов не содержат: у `declare` и `call` одна клетка `where` на все подвиды, то есть наследование пока не отделено от «объявлен в месте». Кодек подвид считает — он лежит в `subkind` ребра (§2.1), и матрица сможет его спросить. **Как подвид записывается в YAML** — отдельным ключом внутри клетки, как `scopeAccess` у `read`, — предложено владельцу; пока решение не принято, форма клетки в документе не меняется.

**`where` в клетке** — тот же язык запросов, что `infer` и `when` (§4.0, одна функция `matches()`), но правая часть — только два оператора: `{ entity: <slug> }` и `{ node: <slug> }`. В корневом YAML — 259 условий по `entity` и 85 по `node`; в md-prettify — 26 и 25. Элементы списка объединяются как `or`.

**`scopeAccess`** — только у отношения `read`: каким путём идёт чтение. `scope: function` — через вызов функции (`{ scope: function, segments: [useTheme, colors] }`: вызов `useTheme()`, затем чтение `colors`) или через параметр типа (`{ scope: function, type: styled-components.DefaultTheme }`); `scope: object` — через объект (`{ scope: object, segments: [props, theme, colors] }`). `segments` — цепочка имён от корня до значения.

**Как матрица проверяется.** Компилятор собирает `actions` в битовую матрицу «кто действует × отношение × цель»: в корневом YAML 27 сущностей и 8 отношений. Проверка всех 450 000 ссылок — один линейный проход по `EdgeCSR`: ребро → строка матрицы того, кто действует (вид узла или сущность) → столбец отношения `edge_kind` (и `subkind`, если в YAML есть подвиды) → есть ли цель в `where`; у `read` — затем `scopeAccess`.

**Что хешируется.** Содержимое матрицы входит в `l4Policy` **у всех четырёх продуктов**: отношение — это политика («какие операции описаны»), а не данные («что написано»), и словарь отношений один. Правка одной клетки меняет только `l4Policy` FA: записи и рёбра те же, пересчитывается одна проверка. У CU, EU, UU их часть политики (`same-import`, `inheritance`, `shared-usages`) — это то же решение «какие отношения читает фильтр», и она тоже в `l4Policy`.

#### Лимиты: где живут и как читаются

Отдельной секции лимитов нет: лимит — это **число в предикате** `infer` правила (§4.1, операторы `gt`, `gte`, `lt`, `lte` по `length`). Поэтому лимит всегда имеет три части: **у чего** считают (путь в записи), **что** считают (`length` — число элементов) и **порог**. Форма одна для всех:

```yaml
# предел внутри rules[].infer
- <путь в записи>: { length: { gt: <N> } }
```

Все пределы обоих `architecture.yaml`:

| Предел | У чего считают (`<путь>`) | Порог | Правило |
| :---- | :---- | :---- | :---- |
| длина файла | `lines` | `> 200` | `no-oversized-files` (оба YAML) |
| файлов в папке | `location.files`, отфильтрованных `where: { filter, by }` | `> 7` | `no-large-folders` (оба YAML) |
| глубина цепочки вызовов и рендеров | `chain` (§2.5, `kind.chain`) | `> 3` | `no-props-drilling` |
| число проброшенных пропов | `forwarded` | `> 3` | `no-props-overload` |
| число членов объекта | `members` | `> 1` | `no-factories` (md-prettify) |
| число мест использования | `references.usedIn` | `>= 2` | `place-where-it-called` |
| число вызовов | `calls` | `>= 2` | `orchestrator` (сущность в md-prettify: контроллер **вызывает**, а не только возвращает) |
| размер папки по `dedupeBy` | `by` | `>= 8` | `by: { length: { gte: 8 } }` |

Первые два — про **размер** (файл, папка), третий и четвёртый — про **глубину** (цепочка, проброс), остальные — про **количество** (члены, использования, вызовы). Числа — пороги проекта, они живут в YAML; в коде их нет. Новое правило с новым пределом — это новый предикат в YAML: компилятор делает по нему остаточную проверку (§4.1: `gt: N > 0`, `gte` — `ResidualClosure`), а `l4Policy` меняется, потому что изменилась политика.

**«Не более трёх» и `kind.chain`.** Цепочка (`kind.chain`, §2.5) — имена звеньев от куска наружу: вызовы **и** рендеры компонентов, через импорт. `PromoBox → Badge` — длина 2; `Page → Section → Article → Content → Button` — длина 4. Условие `chain: { length: { gt: 3 } }` читается так: посчитать звенья цепочки куска; больше трёх — match, правило `no-props-drilling` отвечает на этот кусок. То же для `forwarded`: список проброшенных пропов (`framework.forwarded[]`) длиннее трёх — `no-props-overload`.

#### `report` и `dedupeBy`: как правило отвечает

```yaml
# rules[].report и rules[].dedupeBy
report:
  code: rewrite | remove | split | add | move | merge | rules   # род починки; словарь языка, не проекта
  description: "<text с {what}, {file}, {basename}, {lines}, {dir}>"
  fix:
    message: "<текст починки>"          # необязательный
dedupeBy: [{ node: <slug> }]           # один match на место вместо одного на файл в нём
```

`code` — что делать с записью, на которой правило дало match: `rewrite` (переписать), `remove` (удалить), `split` (разделить), `add` (добавить — например, JSDoc), `move` (перенести), `merge` (слить), `rules` (поправить сам YAML). В корневом YAML: `rewrite` 16, `remove` 10, `split` 4, `add` 2, `move` 2, `merge` 2, `rules` 2; в md-prettify: `rewrite` 7, `remove` 4, `split` 3, `add` 1. `description` — текст сообщения с подстановками из записи. `dedupeBy` сворачивает match по ключу: `no-large-folders` отвечает **один раз на папку**, а не на каждый файл в ней (оба YAML: `dedupeBy: [{ node: packages }]`). Всё это — политика: входит в `l4Policy`, правка `description` или `code` не трогает ни записи, ни индекс.

## **5\. Пять сквозных пошаговых примеров с реальной арифметикой packages/utils/evidence**

### **5.0. Наблюдение, ступени совпадения и проценты**

**Наблюдение (`Observation`).** Один акт сравнения, который сделал матчер: `{ category, rule, state, x, correlationKey?, a?, b? }`. `state` — четыре значения, и никаких других: `match` (сравнение выполнено; сколько в нём совпадения — говорит `x`), `mismatch` (не совпало, `x = 0`), `unavailable` («сравнить не удалось»), `notApplicable` («категория к этой записи неприменима»). `x ∈ [0, 1]` — **evidence**: 1 — совпало точно, меньше 1 — близко, 0 — не совпало. Состояния «partial» в движке нет (`EvidenceState = match | mismatch | unavailable | notApplicable`, `SCORING_VERSION = 3`): близость — это `match` с evidence < 1. Слово «частичный» занято другим смыслом — частичный дубликат (вложенный блок), его определяет Decision Maker.

**Место наблюдения (`a`, `b`).** `a` — позиция того, что матчер сматчил в записи A, `b` — в записи B. Место — **координаты сматченного**: начало и конец того, что сравнили, в строке, которая сматчлена, — `Place = { line, column?, lineEnd?, columnEnd? }`, 0-основные, конец исключительный (как позиции TypeScript). Место приносит матчер, и только он: что он сравнил и где увидел дубликат, то и записано в наблюдение — координаты как он их считает. `if` против `switch` (K8, §2.5): слова разные, каждое место своё — там, где матчер увидел свою ветку. `<ComponentName>` против `<div><button/><ul/></div>` — все четыре к одному: на одной стороне одно место, на другой — место всех четырёх. Строку не ищут и слово в ней не ищут — ни матчер, ни отчёт. Не оценивается: `evidence` читает только `state` и `x`. Одни поля — во всех четырёх продуктах и всех категориях. Отчёт и CLI берут место **из наблюдения** и не ищут его в тексте: одно наблюдение — одна строка в CLI — одна лента на вкладке.

**Откуда матчер берёт координаты.** Из `origin` нормальной формы (§2.5, §2.6): каждый элемент формы — узел оригинала, а узел знает, где он написан, — начало и конец. Матчер сравнивает элементы и копирует координаты сравнённых узлов в наблюдение как есть (`placeOf`, `@md-code/utils/evidence/scoring`). Отдельного поиска нет: элемент уже найден, когда он попал в нормальную форму; конец по длине имени никто не вычисляет.

**Отчёт показывает работу Decision Maker.** Первая и последняя колонки — код двух записей. Между ними — по каким критериям что с чем матчится: на одно наблюдение — одна строка причины против тех строк кода, где матчер увидел сравнённое. Сравнение идёт на основании этого и не по-другому: отчёт читает `a` и `b` своего наблюдения и красит `[column, columnEnd)` — сам он не сравнивает и по тексту не ищет.

**Что именно выкрашено в коде.** Не слово, а весь сматченный элемент — отрезок, который записал кодек (`origin` → `Place`). У разметки это весь написанный открывающий тег с атрибутами (`<TrackButton type="button" …>`); у узла, развёрнутого из компонента, — открывающий тег использования, которое его развернуло (`<ComponentName>`). Поэтому `section`, `h2`, `div`, `span`, `button` получают каждый свой отрезок и свою ленту, а слово `button` внутри `type="button"` не выделяется никогда. Один ко многому (`<ComponentName>` ↔ `<div><button/><ul/></div>`) — у одной стороны один общий отрезок на все пары, у другой — свой отрезок у каждого элемента.

**Structure — пять колонок.** У Structure между кодом и причиной стоят две колонки html-snapshot — что фреймворк строит из каждой стороны (`pair.snapshots`, развёрнутое дерево). Строка снимка несёт отрезок элемента, который записал кодек (`codeFrom`/`codeTo`), — тот же, что у наблюдения; выделение в колонках кода — этот отрезок, без поиска слова в строке. Подписей на лентах нет: лента — только полоса.

**Элемент вне записи.** Когда элемент записи написан не в её строках — объектный литерал `{ ...prev }` разворачивает интерфейс, объявленный в другом месте файла, — декларация элемента лежит вне `[lineStart, lineEnd]` записи. Тогда место элемента — **строка самой записи** (0-основная, как `origin`): все ленты этого элемента идут туда, где написан `{ ...prev }`, а не туда, где объявлен интерфейс.

| state | `a` | `b` | Что писать |
| :---- | :---- | :---- | :---- |
| `match` | есть | есть | `{ line, column, columnEnd }` — элемент в одной строке; `{ line, lineEnd }` — элемент на нескольких строках |
| `mismatch` | есть | — (или наоборот) | только сторона, где элемент есть |
| `unavailable`, `notApplicable` | — | — | ничего — элемента в исходнике нет |

**Отчёт и CLI читают место из наблюдения.** В отчёте нет второго матчера: ни своего выравнивания по словам вида, ни поиска строки в тексте (`findToken` / `findWith` / `locateSteps` и им подобные удалены). Конец ленты — `a` и `b` своего наблюдения, и ничего больше.

| Где | Что рисуется | Чего нет |
| :---- | :---- | :---- |
| Вкладка | одна лента на одно наблюдение `match` / `mismatch`; обе стороны — `a` и `b` | ленты и концы, которых нет среди наблюдений |
| Средняя колонка | **причина** — почему левая и правая часть дубликат или нет: одна строка на наблюдение, напротив своих строк кода | `вид:вид` (`if:if`, `call:call`); числа вместо объяснения |
| Ховер | один сегмент — одна лента: наведённый элемент подсвечивает своё наблюдение и его пару | вся группа вида целиком |
| Доска | лента отличается от другой ленты **местом** (`a`, `b`), не названием: две ленты на разных строках никогда не склеиваются | склейка по одинаковому слову |
| CLI | одна строка на категорию (UU — Signature, Structure, AST, Control flow; EU — Methods, Signature, Values, Inheritance; CU — Structure, Styles, Behavior, Accessibility, Framework): имя категории, счёт, пары строк | `n/k`, вес, вклад, «it compares …», полный путь в каждой строке |

**Имя элемента — часть наблюдения.** Наблюдение называет то, что сравнило: `pow` ↔ `pow`, `if` → `switch`, `"file-read"` ↔ `"file"`. Имена (`a`, `b`) лежат в `correlationKey` и печатаются средней колонкой и CLI. Наблюдение без имени (`correlationKey` пуст) не объясняет причину и в отчёт не попадает.

| `state` | `x` | Средняя колонка пишет |
| :---- | :---- | :---- |
| `match` | 1 | `pow ↔ pow` — одно и то же |
| `match` | 1 | `if → switch` — та же ветка, записанная иначе (правило `BRANCH{if}~BRANCH{switch}`) |
| `match` | < 1 | `name` + процент близости |
| `mismatch` | 0 | `"file-read" ↔ "file"` — разные значения |
| одна сторона | — | `result` — есть только на одной стороне |

**Совпадение не булево — у него есть ступени (разный вес).** Одна и та же конструкция, записанная по-разному, — это 1.0; близкая, но не та же — своё значение меньше 1; чужая — 0:

| Ступень | Что это | evidence (`x`) | Пример |
| :---- | :---- | :---- | :---- |
| **Эквивалентность** | один узел нормальной формы (§2.5) | **1.0** (`match`) | `c ? a : b` ≡ `if (c) x = a; else x = b;`; `strong` ≡ `b`, `em` ≡ `i` |
| **Близость** | похожее, но не то же; значение — **своё у каждой пары**, не формула | `BRANCH{if}` ↔ `BRANCH{switch}` — **0.8**; `LOOP{while}` ↔ `LOOP{for}` — **0.5**; `article` / `header` / `footer` ↔ `div` — **0.7**; `figure` ↔ `div` — **0.6**; `p` ↔ `div` — **0.3**; `h2` ↔ `div` — **0.2** | см. «Пример 4 (CU): HTML-разметка» |
| **Чужое** | не близко вовсе | **0** (`mismatch`) | `BRANCH` ↔ `LOOP`; `strong` ↔ `div` |

**Близость — таблица, а не формула.** `BRANCH{if}` и `BRANCH{switch}` куда ближе друг к другу, чем `while` к `if`: одна и та же цепочка условий, записанная по-разному, — **0.8**; `LOOP{while}` ↔ `LOOP{for}` — **0.5**. В разметке `article` / `header` ↔ `div` — **0.7**, а `h2` ↔ `div` — **0.2** (заголовок и контейнер далеко друг от друга). Значения знает **матчер** — он и приносит evidence; `evidence` таблиц не знает (доменно-слепой). Для числовых величин стилей — `1 − |a−b| / max(a, b)`; для RGB-цветов — `1 − ΔRGB / 255`; для box-shadow — среднее по 5 компонентам; и т. д. Близкая пара видов образует своё наблюдение `match` с evidence < 1 и правилом `<вид слева>~<вид справа>` (`BRANCH{if}~BRANCH{switch}`): счётчики обоих видов уменьшаются на 1, остаток считается как обычно (вид без пары — `mismatch`).

**Наблюдение — на элемент, а не на правило.** Одно сопоставление элемента пары — одно наблюдение: 4 совпавших `BRANCH{if}` — четыре `match`-наблюдения; 30 близких пар `BRANCH{if}~BRANCH{switch}` — 30 наблюдений `match` с evidence 0.8. `rule` — только ключ веса и группы затухания, он ничего не суммирует и не усредняет. `evidence` сам не судит, близкая пара или нет, и ничего не увеличивает и не уменьшает «за близость»: он берёт готовые наблюдения (`state`, `x`) от матчера и считает. Что отсюда следует арифметически: каждое оценённое наблюдение (`match` или `mismatch`) приносит свою `evidenceWeight` в `mass` — `volume = mass / (mass + m)` растёт к 100 %, а с ним `conf` и `score_cat` (30 наблюдений при `m = 10` дают `volume = 30 / (30 + 10) = 75 %`); в `raw% = 100·Σ(scoreWeight·x)/ΣscoreWeight` входит готовый `x` каждого оценённого наблюдения: `match` — 1.0, близость — 0.8, `mismatch` — 0. `unavailable` входит в `n`, но не в `k` — штрафует `validity`; `notApplicable` не входит никуда; малая `mass` — `volume` (одна пара при `m = 2` — `volume = 1 / 3 = 33 %`).

**`evidence` доменно-слепой:** семейств и видов он не знает — разный вес совпадения приходит к нему готовым `x` наблюдения и весом правила (`ruleWeights`: `scoreWeight` — в `raw`, `evidenceWeight` — в `mass`).

**Как из наблюдений получается балл (в процентах).** Ровно то, что считает `@md-code/utils/evidence/scoring` (`SCORING_VERSION = 3`; версия входит в `l4Policy` CU, EU и UU — смена движка пересчитывает вердикты сама):

1. `raw% = 100 · Σ(scoreWeight · x) / Σ scoreWeight` — по оценённым наблюдениям (`match`, `mismatch`). `notApplicable` не входит ни во что; `unavailable` входит в `n`, но не в `k`, — штрафует `validity`.
2. `mass = Σ evidenceWeight · decay^j` — `j`-е повторение внутри группы `rule + correlationKey` (без `correlationKey` — группа из одного); `decay = 0.5` → веса повторов 100 %, 50 %, 25 %, …
3. `validity% = 100 · (alpha + k) / (alpha + beta + n)`; `volume% = 100 · mass / (mass + m)`; `conf% = validity% · volume% / 100` (при `n = 0` → `conf = 0`).
4. `score_cat% = raw% · conf% / 100` — категория демпфируется **собственной** уверенностью: идеальный `raw` при малом `mass` даёт мало.
5. `вклад = weight_c · score_cat` (в п.п.); `итог = Σ вклад`. Веса категорий **не ренормализуются**: категория с `notApplicable` даёт 0, её вес другим не передаётся.
6. `итог ≥ threshold` → `Duplicate`, иначе `NoMatch` (порог — политика продукта).

**Единые параметры всех трёх примеров (и дефолты CU, EU, UU):** `ConfidenceConf = { alpha: 2, beta: 1, m: 2.0, penaltyExponent: 1.0, decay: 0.5 }`.

### **Пример 1 (CU \+ FA): PromoBox (styled-components) против PromoPanel (Tailwind)**

В качестве исходников взяты два компонента из duplicates.md26, размещённые в packages/components/molecules/PromoBox/PromoBox.tsx (record\_id \= 201) и packages/components/molecules/PromoPanel/PromoPanel.tsx (record\_id \= 202). Оба импортируют атом \<Badge /\> из packages/components/atoms/Badge/index.tsx и используют одинаковые ссылки open, active, toggle: PromoBox стилизует 5 обёрток через styled.\* (Section, Title, Row, Label, TrackButton, 12 CSS-деклараций), а PromoPanel использует нативные HTML-теги с 12 утилитарными Tailwind-токенами (11 уникальных, так как cursor-pointer повторяется на \<span\> и \<button\>)26.

#### **Шаг 1\. Однопроходная нормализация и двухпоточная эмиссия (CU \+ FA)**

Внутри одного батча IndexRunner единый React-резолвер (react-html.ts) вместе со styled-css.ts и tailwind-css.ts из @md-code/utils/normalize/ переводит оба компонента в каноническое DOM-дерево section \> \[h2, div \> \[ref(Badge), span\], button\], отбрасывая текстовые узлы ("Weekly deal", "Monthly offer", "Track", "Save"). Локальные styled-блоки Section, Title, Row, Label, TrackButton привязываются к соответствующим узлам разметки PromoBox (и одновременно фиксируются как отдельные записи styleBlock для FA one-responsibility), а 12 Tailwind-токенов PromoPanel преобразуются в эквивалентные CSS-декларации (p-\[14px\] \-\> padding: 14px, bg-\[\#fafafa\] \-\> background-color: \#fafafa, rounded-\[5px\] \-\> border-radius: 5px, text-\[19px\] \-\> font-size: 19px, text-\[\#0d0d0d\] \-\> color: \#0d0d0d, tracking-\[0.6px\] \-\> letter-spacing: 0.6px, flex \-\> display: flex, gap-\[10px\] \-\> gap: 10px, shadow-\[0\_1px\_2px\_\#00000018\] \-\> box-shadow: 0 1px 2px \#00000018, cursor-pointer \-\> cursor: pointer, opacity-95 \-\> opacity: 0.95)4.

| Контур и поток данных | Запись 201 (PromoBox, styled-components) | Запись 202 (PromoPanel, Tailwind) |
| :---- | :---- | :---- |
| **Поток 1 (`record_blobs`, zstd)** | точное DOM-дерево + 12 CSS-деклараций (`18px`, `#f0f0f0`, `8px`, `17px`, `#1a1a1a`, `0.4px`, `flex`, `14px`, `0 1px 3px #00000020`, `pointer`×2, `0.85`) | точное DOM-дерево + 12 CSS-деклараций (`14px`, `#fafafa`, `5px`, `19px`, `#0d0d0d`, `0.6px`, `flex`, `10px`, `0 1px 2px #00000018`, `pointer`×2, `0.95`) |
| **Поток 2 CU (PostingCSR, 23 общих ключа)** | DOM (6): `cu:dom:tag:{section,h2,div,span,button}`, шингл `section>h2+div+button`; Styles (13): 11 ключей `cu:styles:prop:*` (ANY, в т. ч. `font-size`, `padding`, `cursor` count=2) + 2 exact: `display=flex`, `cursor=pointer` count=2; FW/A11y/Beh (4): `Badge`, `aria-pressed`, `onClick`, `onMouseEnter` | те же 23 ключа CU — 100% пересечение в PostingCSR, несмотря на разные диалекты стилей |
| **Поток 2 FA (PostingCSR, динамические ключи)** | `fa:entity:molecule`, `fa:infer:framework.css.templates.length>0`, `…literals.any.kind=dimension`, `…=hash`, `…=number`, `fa:entity:styleBlock` | `fa:entity:molecule`, `fa:infer:framework.tailwind.classes.any.known=true` |
| **Поток 2 (EdgeCSR)** | 201 → `packages/components/atoms/Badge/index.tsx#Badge`, отношение `call` | 202 → `packages/components/atoms/Badge/index.tsx#Badge`, отношение `call` |

#### **Шаг 2\. Избирательные фильтры CU (same-import) и 5 чистых матчеров**

После отбора пары (201, 202\) через PostingCSR включается категориальный фильтр cu/filter/same-import.ts. Через общий `EdgeCSR` он видит, что оба компонента ведут одно и то же отношение — `call` с подвидом `framework` — к одной и той же цели packages/components/atoms/Badge/index.tsx\#Badge; рёбра посчитаны один раз кодеком `markup/` (§2.6), а не тапом CU. В соответствии с разведением контуров9, фильтр **вычищает внутренний DOM и CSS компонента \<Badge /\> из категорий structure и styles** (исключая засорение базы и ложную инфляцию HTML/CSS-совпадений), но **сохраняет \<Badge /\> нетронутым для категории framework**, где совпадение переиспользуемых компонентов (вроде композиции Page \> Section \> Article \> Content \> Button \* 2) является прямым сигналом дублирования композиции9.

Далее лёгкий Match-воркер распаковывает Поток 1 и запускает 5 чистых матчеров (без весов и порогов). Для числовых величин применяется ![][image11], для RGB-цветов — ![][image12], для box-shadow — среднее по 5 компонентам (x, y, blur, rgb, alpha)4:

| Элемент и CSS-свойство (matcher/styles.ts) | PromoBox | PromoPanel | `a` (PromoBox) | `b` (PromoPanel) | rule | correlationKey | state | Значение x |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| section.padding | 18px | 14px | 5:2–15 | 46:15–23 | css\_numeric | prop:padding | match | 0.777778 |
| section.background-color | \#f0f0f0 | \#fafafa | 6:14–21 | 46:24–36 | css\_color | prop:background-color | match | 0.960784 |
| section.border-radius | 8px | 5px | 5:12–15 | 46:37–50 | css\_numeric | prop:border-radius | match | 0.625000 |
| h2.font-size | 17px | 19px | 11:13–17 | 49:19–30 | css\_numeric | prop:font-size | match | 0.894737 |
| h2.color | \#1a1a1a | \#0d0d0d | 12:9–16 | 49:37–44 | css\_color | prop:color | match | 0.949020 |
| h2.letter-spacing | 0.4px | 0.6px | 13:18–23 | 49:46–62 | css\_numeric | prop:letter-spacing | match | 0.666667 |
| div.display | flex | flex | 17:11–15 | 52:20–24 | css\_keyword | display:flex | match | 1.000000 |
| div.gap | 14px | 10px | 18:7–11 | 52:25–35 | css\_numeric | prop:gap | match | 0.714286 |
| div.box-shadow | 0 1px 3px \#00000020 | 0 1px 2px \#00000018 | 19:2–33 | 52:36–64 | css\_complex | prop:box-shadow | match | 0.883333 |
| span.cursor | pointer | pointer | 23:10–17 | 54:23–37 | css\_keyword | **cursor:pointer** (idx 0\) | match | 1.000000 |
| span.opacity | 0.85 | 0.95 | 24:11–15 | 54:38–48 | css\_numeric | prop:opacity | match | 0.894737 |
| button.cursor | pointer | pointer | 28:2–17 | 60:17–31 | css\_keyword | **cursor:pointer** (idx 1\) | match | 1.000000 |

В `a` и `b` — то, что записал матчер: у PromoBox — вся декларация (`padding: 18px`), у PromoPanel — токен класса (`p-[14px]`) в его строке; колонки пишутся там, где их даёт кодек (у Tailwind-токена — строка).

Остальные 4 матчера формируют ещё 14 match (все match, x \= 1.0): structure.ts — 5 собственных HTML-тегов (dom\_tag) \+ выравнивание дерева (dom\_tree\_align); framework.ts — \<Badge\> (component\_ref) \+ пропы tone="muted", count={2} (component\_props); a11y.ts — section+h2 (landmark\_heading), button\[type="button"\] (button\_type), aria-pressed (aria\_attr); behavior.ts — onMouseEnter={open}, onClick={toggle} (event\_handler), aria-pressed={active} (prop\_binding)4. Все 26 match кэшируются в `match_cache`.

#### **Шаг 3\. Расчёт packages/utils/evidence и эффект смены весов (framework 0.3 \-\> 0.7, styles 0.5 \-\> 0.1)**

При весах правил (dom\_tag: 1.0/1.0, dom\_tree\_align: 2.0/2.0; css\_numeric: 1.0/1.0, css\_color: 1.2/1.2, css\_keyword: 0.8/0.8, css\_complex: 1.5/1.5; component\_ref: 2.0/1.5, component\_props: 1.0/1.0; landmark\_heading: 1.0/1.0, button\_type: 1.0/1.0, aria\_attr: 1.5/1.5; event\_handler: 1.5/1.5, prop\_binding: 1.0/1.0) и пороге threshold \= 0.55 в категории styles включается корреляционное затухание: второй match cursor:pointer получает множитель ![][image13] и вносит 0.40 вместо 0.80, давая итоговую массу styles \= 11.9000 (при сумме scoreWeight \= 12.30)1.

| Категория | raw % | mass | n / k | validity % | volume % | conf % | score_cat % | вклад W1, п.п. (вес) | вклад W2, п.п. (вес) |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| **styles** | 86.10 | 11.90 | 12 / 12 | 93.33 | 85.61 | 79.90 | **68.80** | 34.40 (0.50) | 6.88 (0.10) |
| **framework** | 100.00 | 2.50 | 2 / 2 | 80.00 | 55.56 | 44.44 | **44.44** | 13.33 (0.30) | 31.11 (0.70) |
| **structure** | 100.00 | 7.00 | 6 / 6 | 88.89 | 77.78 | 69.14 | **69.14** | 6.91 (0.10) | 6.91 (0.10) |
| **a11y** | 100.00 | 3.50 | 3 / 3 | 83.33 | 63.64 | 53.03 | **53.03** | 2.65 (0.05) | 2.65 (0.05) |
| **behavior** | 100.00 | 4.00 | 3 / 3 | 83.33 | 66.67 | 55.56 | **55.56** | 2.78 (0.05) | 2.78 (0.05) |
| **ИТОГО (decide)** | — | **28.90** | **26 / 26** | **88.97** | 73.77 \-\> 61.74 | 65.63 \-\> 51.44 | — | **60.07 % (≥ 55 → Duplicate)** | **50.33 % (< 55 → NoMatch)** |

Неочевидный, но фундаментальный результат движка evidence: несмотря на то, что framework имеет идеальный raw \= 100 %, а styles только 86.10 %, перенос 0.40 веса со styles на framework **понижает** итоговую оценку на 9.74 п.п. (с 60.07 % до 50.33 %), меняя вердикт с Duplicate на NoMatch4. Это прямое следствие по-категорийной защиты от бедных доказательств: 12 стилей насыщают volume категории styles до 85.61 %, тогда как один общий \<Badge\> даёт mass \= 2.50 и volume \= 55.56 % (conf \= 44.44 %). Сам пересчёт выполняется строго на слое L4 за 0 вызовов Matcher4.

#### **Шаг 4\. Динамический match правил FA (proper-values, no-tailwind, one-responsibility)**

На тех же общих буферах PostingCSR и record\_blobs (0 дополнительных парсов AST) выполняется fa/runSaga:

1. **no-tailwind:** один поиск в PostingCSR по ключу `fa:infer:framework.tailwind.classes.any.known=true` минус `ignore` из `nodes` (`tests` назван ребёнком узла — маска собрана компилятором из конфига) мгновенно возвращает 202 (PromoPanel) и формирует ошибку code: "rewrite" с перечнем всех найденных утилит (p-\[14px\], bg-\[\#fafafa\], ...)4.  
2. **proper-values (d):** маска `where` выбирает объединение `fa:entity:{atom,molecule,section}`, пересекается с объединением 4 динамических ключей PostingCSR (`…literals.any.kind=dimension`, `…=hash`, `…=number`, `…=percentage`) \-\> попадает 201 (PromoBox). Остаточный предикат Потока 1 применяет text notIn \["0", "1px", "100%", ...\] и prop notIn \["transition", "flex", ...\], корректно отсеивая **и 0, и 1px** из box-shadow: 0 1px 3px \#00000020, и репортит ровно 10 сырых литералов (18px, \#f0f0f0, 8px, 17px, \#1a1a1a, 0.4px, 14px, 3px, \#00000020, 0.85)4.  
3. **one-responsibility:** побитовое AND масок `fileEntities.any.framework.css.templates.length>0` и `…component=true` даёт match на файле PromoBox.tsx, так как он совмещает 5 объявлений styleBlock и компонент PromoBox4.

### **Пример 2 (UU): calcScore A (if/else \+ тернарники) против calcScore B (switch(true) \+ временные переменные)**

Обе версии calcScore(base, factor, bonus, penalty): number из duplicates.md26 дают одно и то же число на любых входах. **Это дубликат.** Полный разбор данных по шести стадиям — `uu-workflow.md`; здесь — что показывает пример.

#### **Шаг 1. Что функция написала → запись UU (Поток 1)**

Тап UU читает тело один раз и раскладывает его в представления, которые читают матчеры:

| Что в исходнике | Куда попадает в записи |
| :---- | :---- |
| `function calcScore(base: number, …): number` | `signature` — имя, типы параметров, тип возврата |
| `Math.pow(bonus, 2)`, `Math.sqrt(…)`, … | `calls` — по каким функциям |
| `result > 100`, `result * 0.85`, … | `leaves` — операторы и литералы по отдельности |
| `if (…) {…} else if (…)`, `cond ? a : b`, `switch (x)` | `unigrams` — сколько каких ветвлений; `steps` — последовательность шагов |

**Ветвление — одно семейство, но не один узел.** Тернарник `c ? a : b` и `if (c) x = a; else x = b;` — **одно и то же** (как `strong` / `b`). `switch (x) { case … }` и цепочка `if` — **похожее, но не то же** (как `div` / `main` / `section` / `article`): у `switch` есть fallthrough и `break`. Поэтому при поиске совпадений тернарник и `if` стоят **рядом**, `switch` и `if` — **чуть дальше**, `switch` и `for` — далеко.

Ветка B, записанная через `if`:

```ts
case result > 50 && result <= 100: {
  if (penalty < 0) {
    result = result + Math.abs(penalty) * 0.5;
  } else {
    result = result - penalty * 0.3;
  }
}
```

и та же ветка A, записанная тернарником:

```ts
result = result + (penalty < 0 ? Math.abs(penalty) * 0.5 : -penalty * 0.3);
```

Ветка A (тернарник) и ветка B (`if / else` с временной переменной) — **одна и та же ветка**: то же условие, те же два значения, тот же результат. Нормальная форма приводит их к одному виду, и совпадение находится.

#### **Шаг 2. Индекс, фильтры и матчеры UU**

В Поток 2 (PostingCSR) уходят ключи `uu:<категория>:<вид>:<имя>` (`uu:sig:name:calcScore`, `uu:cf:step:if`, `uu:ast:call:Math.pow`, `uu:ast:operator:>`). Унарные фильтры (`no-structure`, `anonymous`, `usages`) и парные (`known-duplicates`, `shared-usages`, `owner-part`) пропускают пару в матчеры. Матчеры сравнивают по категориям и возвращают match — без весов и порогов:

| Категория | Что видит матчер | A | B | Исход |
| :---- | :---- | :---- | :---- | :---- |
| `signature` | **имена** и **типы**. Имена — пять правил, по одному на род имени, каждое — наблюдение на элемент со своим местом: `declaredName` (имя функции; близость через `nameSimilarity`, как и раньше), `paramName` (имена параметров), `variableName` (имена `const` / `let` / `var` в теле), `nestedFunctionName` (имена функций, объявленных внутри), `destructuringName` (**локальные** имена в деструктуризации: `{ a, b: c, ...rest }` → `a`, `c`, `rest`; ключ `b` — свойство, не имя). Типы и возврат — как раньше: `paramType`, `returnType`, `returnValue`. Четыре новых правила весят столько же, сколько `paramType`. | `calcScore(number×4): number`; имена: `calcScore`, `base`, `factor`, `bonus`, `penalty`, `result` | то же | match, 1.0 |
| `ast` | вызовы, операторы, литералы | `{pow 1, sqrt 1, abs 2, round 1}`, `> ×7, < ×3, * ×9 …`; литералы — 14 уникальных, 27 вхождений | то же после `x + (-y)` ≡ `x - y` | match ×99, mismatch ×3 (`=`: в `default` у B присваивание отдельным оператором; `true` — субъект `switch (true)`; один идентификатор) — raw 97.06 % |
| `structure` | виды узлов | `if 3, cond 7, switch 0, let 1` | `if 7, cond 0, switch 1, let 4` | одна форма: `RETURN` — **match** (3 выхода и 3); `VAR` — **match ×2**; ни одного `BRANCH` |
| `control-flow` | последовательность шагов | свернувшаяся форма: 6 шагов | та же форма: 6 шагов | **match ×6** — каждый шаг находит пару |

#### **Шаг 3. Вердикт**

**Что говорит исходник.** По коду (AST-разбор `calcScore` A и B): сигнатура, вызовы и все литералы идентичны; операторы — тоже, кроме `-` (одно и то же, записано по-разному). Расходится только запись ветвления (`if` 3/7, тернарник 7/0, `switch` 0/1) и число временных переменных (`let` 1/4). Это дубликат, отличающийся только формой записи.

**Что даёт движок.** На match матчеров `evidence` (веса UU 0.2 / 0.3 / 0.3 / 0.2, `threshold = 0.41`) выдаёт `Duplicate`: сигнатура, вызовы, литералы и операторы совпали; `structure` и `control-flow` сравнивают нормальную форму (`BRANCH{if}` против `BRANCH{switch}` — близость, не ноль).

**Проценты по категориям (после нормальной формы, §5.0):**

| Категория | Наблюдения после нормальной формы, x | raw % | mass | n / k | validity % | volume % | conf % | score_cat % | вес | вклад, п.п. |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| **signature** | `declaredName` match ×1; `paramType` match ×4 (тип `number`, одна группа → затухание 100 → 50 → 25 → 12.5); `returnType` match ×1 — **строка снята до того, как `signature` получил правила имён (`paramName`, `variableName`, `nestedFunctionName`, `destructuringName`; «Шаг 2»): переснять прогоном, наблюдений станет больше** | 100.00 | 3.875 | 6 / 6 | 88.89 | 65.96 | 58.63 | 58.63 | 0.20 | **11.73** |
| **structure** | `RETURN` match ×1 (один узел, выходов 3 и 3 — K3); `VAR` match ×2 (`let result` и `result = SELECT` — одна и та же форма, K13/K14) | 100.00 | 3.000 | 3 / 3 | 83.33 | 60.00 | 50.00 | 50.00 | 0.30 | **15.00** |
| **ast** | `callTargetName` match ×5; `operator` match ×35; `literalValue` match ×27; `identifierShape` match ×30 + 0 ×1 (одна времянка B) | 98.98 | 98.000 | 98 / 98 | 99.01 | 98.00 | 97.03 | 96.04 | 0.30 | **28.81** |
| **control-flow** | `stepKind` match ×6; `varKeyword` match ×1 — формы одинаковы, каждый шаг находит пару | 100.00 | 7.000 | 7 / 7 | 90.00 | 77.78 | 70.00 | 70.00 | 0.20 | **14.00** |
| **ИТОГО** | **114 наблюдений** | — | **111.875** | **114 / 114** | 99.15 | 98.24 | 97.40 | — | — | **69.54 % (≥ 41 → Duplicate)** |

**Измерено прогоном** (`decision-smoke`, `SCORING_VERSION = 3`): **0.695376** → `Duplicate`. A и B дают **одну и ту же нормальную форму** — `VarDecl` ×1, `Assign` ×1 (`result = SELECT`), `SELECT` ×10, `RETURN` с тремя выходами, `BRANCH` — 0 (K1, K3, K13, K14). Из 114 наблюдений несовпадает **одно** — `identifierShape`: одна времянка B не подставляется. Всё остальное, что расходится в исходнике (`if` 3/7, тернарник 7/0, `switch` 0/1, `let` 1/4), снимается нормальной формой. По записи (слой 1) A и B разные — это видят только правила FA («Пример 5 (FA)»).

**Как выглядит нормализация.** Канонизация — две ступени, и путать их нельзя.

| Ступень | Что это | Пара | Аналогия |
| :---- | :---- | :---- | :---- |
| **Эквивалентность** | одно и то же, приводится к **одному узлу** | `c ? a : b` и `if (c) x = a; else x = b;` | `strong` / `b` — одно и то же |
| **Близость** | похожее, но **не то же**; остаются разными узлами одного семейства | `switch (true) { case … }` и цепочка `if / else if` | `div` / `main` / `section` — не одно и то же |

**Почему `switch` ≠ `if`.** У `switch` есть fallthrough, `break` и своя область видимости кейса; у цепочки `if` этого нет. Отождествлять их нельзя — канонизация не имеет права менять смысл.

**Как выглядит близость в записи.** Два семейства, у каждого подвиды; что совпадает точно — тот же узел:

| Что написано | Семейство | Узел | Подвид |
| :---- | :---- | :---- | :---- |
| `if (c) {…} else {…}` | `BRANCH` | `BRANCH` | `if` |
| `c ? a : b` | `BRANCH` | **тот же узел** — тернарник и `if`-с-присваиванием неразличимы | `if` |
| `switch (x) { case … }` | `BRANCH` | `BRANCH` | `switch` |
| `while (c) {…}` | `LOOP` | `LOOP` | `while` |
| `for (; c;) {…}` | `LOOP` | **тот же узел** — условие и тело те же, инита и шага нет | `while` |
| `for (init; c; step) {…}` | `LOOP` | `LOOP` | `for` |
| `do {…} while (c)` | `LOOP` | `LOOP` | `do-while` — условие проверяется после тела |
| `for (x of ys) {…}` | `LOOP` | `LOOP` | `for-of` — перебор коллекции |

**Значение близости.** Тернарник ↔ `if` — **1.0** (один узел); `strong` ↔ `b` — **1.0**; `switch` ↔ цепочка `if` — **0.8**; `while` ↔ `for` — **0.5**; `article` / `header` ↔ `div` — **0.7**; `h2` ↔ `div` — **0.2**; `switch` ↔ `for` — **0** (разные семейства); `strong` ↔ `div` — **0** (разные семейства). Тогда A и B совпадают не потому, что `switch` притворился `if`, а потому, что тернарники и `if`-с-присваиванием совпали точно, а `switch` против цепочки — близко. Для этого запись приводится к нормальной форме — так делает `ts-canonical-ir.ts` из §1.2. **Ступень эквивалентности — три правила, все три обязательны:**

| # | Правило | Что в исходнике | Что в нормальной форме |
| :---- | :---- | :---- | :---- |
| 1 | условное **присваивание** | `c ? a : b` и `if (c) x = a; else x = b;` | один узел `SELECT` |
| 2 | условный **возврат** — тернарник это `if` + `return` | `return c ? a : c2 ? b : e;` и `if (c) { return a; } else if (c2) { return b; } else { return e; }` | **один узел**: один `RETURN` с вложенным `SELECT` |
| 3 | одноразовая переменная и знак | `let t = …; f(t)` (один раз читана, не переприсвоена); `x + (-y)` | подставлена; `x - y` |

`break;` в конце ветки `switch` — не шаг, а синтаксис `switch` (как `;`): в нормальной форме его нет, и `CONTROL` из `break` не возникает. Все три правила — эквивалентность: смысл не меняется (условие то же, результат тот же), и ни один продукт не видит в нормальной форме разницы между тернарником в `return` и цепочкой `if / else` с `return`. Сколько слов `return`, `if`, `switch` **написано** — знает не нормальная форма, а слой 1: кодек считает узлы оригинала (`ReturnStatement`, `IfStatement`, `SwitchStatement`, `ConditionalExpression`) при том же разборе и отдаёт их рядом с формой (`written`), не входя в неё. Их читает только правило FA (подробно — «Пример 5 (FA)»).


### **Пример 3 (EU \+ проекция на FA): классы, Error, интерфейсы, объектные литералы и переиспользование индекса**

Рассмотрим две пары сущностей в packages/api/:

1. **Пара A (interface vs class extends Error):** record\_id \= 301 (packages/api/types.ts: export interface ApiErrorShape extends Error { readonly code: string; readonly statusCode: number; readonly message: string; readonly retryable: boolean; toPayload(): ErrorPayload; }) против record\_id \= 302 (packages/api/payment-error.ts: export class PaymentGatewayError extends Error с идентичными 4 полями и методом toPayload(), но без implements ApiErrorShape).  
2. **Пара B (runtime-объекты с динамическим полем process.env):** record\_id \= 303 (const defaultRetryPolicy \= { maxAttempts: 3, backoffMs: 250, jitter: true, timeoutMs: Number(process.env.API\_TIMEOUT) }) против record\_id \= 304 (const fallbackRetryPolicy \= { maxAttempts: 3, backoffMs: 200, jitter: true, timeoutMs: Number(process.env.FALLBACK\_TIMEOUT) }).

#### **Шаг 1\. Индексация, фильтры и 4 матчера EU с расчётом evidence**

Нормализатор сущности в `@md-code/utils/normalize/ast/` (общий, §1.2) сводит классы, интерфейсы, типы и объектные литералы к единому CanonicalEntityShape (где свойства и методы унифицированы в одну категорию methods9). В PostingCSR попадают ключи членов (`eu:member:prop:code`, `…:message`, `…:retryable`, `…:statusCode`) и предка (`eu:inherit:Error`), а в EdgeCSR — отношения `declare` (301 \-\> global\#Error: интерфейс объявляет себя наследником `Error`) и (302 \-\> global\#Error: класс объявляет себя наследником `Error`) — §4.3, девятого отношения «наследование» нет. Парный фильтр eu/filter/inheritance.ts читает по EdgeCSR отношения `declare` с целью-предком: есть ли между 301 и 302 общее объявление наследования. Поскольку PaymentGatewayError не объявляет себя реализацией ApiErrorShape, пара проходит дальше (добавление `implements ApiErrorShape` создаст отношение `declare` (302 \-\> 301) и немедленно отфильтрует пару до Matcher).

Веса EU: methods \= 0.45, signature \= 0.35, inheritance \= 0.10, values \= 0.10, threshold \= 0.504. Ниже показано строгое различие между notApplicable и unavailable в формулах packages/utils/evidence1:

| Пара EU и категория | match матчера | raw % | mass | n / k | validity % | volume % | conf % | score_cat % | вклад, п.п. |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| **Пара A: methods (0.45)** | 4 поля \+ метод toPayload (все match, 100 %) | 100.00 | 5.50 | 5 / 5 | 87.50 | 73.33 | 64.17 | 64.17 | **28.88** |
| **Пара A: signature (0.35)** | 4 типа (2× string \-\> затухание), ret:ErrorPayload, имя (40 %) | 90.00 | 5.50 | 6 / 6 | 88.89 | 73.33 | 65.19 | 58.67 | **20.53** |
| **Пара A: inheritance (0.10)** | Общий предок Error (match, 100 %) | 100.00 | 1.50 | 1 / 1 | 75.00 | 42.86 | 32.14 | 32.14 | **3.21** |
| **Пара A: values (0.10)** | У interface нет runtime-значений \-\> **notApplicable** | 0 | 0 | **0 / 0** | 0\* | 0 | 0 | 0 | **0.00** |
| **ИТОГО Пара A** | Вес values (0.10) не ренормализуется | — | **12.50** | **12 / 12** | 87.15 | 62.95 | — | — | **52.62 % (≥ 50.4 → Duplicate)** |
| **Пара B: methods (0.45)** | 4 поля (maxAttempts, backoffMs, jitter, timeoutMs) | 100.00 | 4.00 | 4 / 4 | 85.71 | 66.67 | 57.14 | 57.14 | **25.71** |
| **Пара B: signature (0.35)** | 4 типа (3× number \-\> ![][image15]), имя (67 %) | 96.33 | 3.25 | 5 / 5 | 87.50 | 61.90 | 54.17 | 52.18 | **18.26** |
| **Пара B: inheritance (0.10)** | Объектные литералы без наследования \-\> **notApplicable** | 0 | 0 | **0 / 0** | 0\* | 0 | 0 | 0 | **0.00** |
| **Пара B: values (0.10)** | 3==3 (100 %), 250 vs 200 (80 %), true==true (100 %), timeoutMs \-\> **unavailable** | 93.33 | 3.00 | **4 / 3** | 71.43 | 60.00 | 42.86 | 40.00 | **4.00** |
| **ИТОГО Пара B** | unavailable дал n \= 4 \> k \= 3, оштрафовав validity | — | **10.25** | **13 / 12** | 82.01 | 57.67 | — | — | **47.98 % (< 50.4 → NoMatch)** |

\*Примечание к таблице: при n \= 0 вспомогательная функция confidenceOfList вычисляет априорное validity \= 2 / 3 \= 0.666667, но сразу обнуляет confidence \= 0, а decide.ts через validityOf принимает эффективное validity \= 0, поэтому пустая категория вносит 0 в агрегированную валидность и 0 в итоговый балл1.

#### **Шаг 2\. Переиспользование того же индекса в FA (0 повторных парсов)**

Записи packages/api/types.ts и packages/api/payment-error.ts уже проиндексированы в общих files, PostingCSR и EdgeCSR. Компилятор FA присваивает ApiErrorShape сущность fa:entity:sharedTypes, PaymentGatewayError — fa:entity:class, а defaultRetryPolicy / fallbackRetryPolicy — fa:entity:data5. Закрытое дерево nodes через PathCanonicalizer сопоставляет оба файла узлу api (@md/api), где разрешённый список entity допускает class, data и sharedTypes5. Матрица actions по общему EdgeCSR проверяет, что packages/api/\* не импортирует ничего из apps/ (import-flow) и что доступ к class/data/sharedTypes соблюдает границы node: root. Если же defaultRetryPolicy объявлен через let на уровне модуля, динамический индексный ключ fa:infer:mutable=true в пересечении с отсутствием объемлющей функции/блока немедленно активирует правило no-hidden-store прямо по PostingCSR5.

### **Пример 4 (CU): HTML-разметка — `article`-карточка против div-разметки**

В `duplicates.md` (`<!-- Layout HTML -->`) одна и та же карточка записана дважды: слева — семантическими тегами (`article` → `header` → `h2`; `figure` → `img`; `p`; `footer` → `a`), справа — на `div` (`div.card` → `div.card-header` → `div.card-title`; `div.card-media` → `img`; `div.card-body` → `div.card-text`; `div.card-footer` → `a`). Элементов 8 и 8, порядок один и тот же; `img`, `a` и их атрибуты (`src`, `alt`, `width`, `height`, `href`) совпадают буквально.

**Пары тегов и их evidence.** Один элемент слева против одного справа — одна пара, одно наблюдение; значение берётся из таблицы близости тегов (не из одной формулы):

| # | Слева | Справа | Что это | evidence |
| :---- | :---- | :---- | :---- | :---- |
| 1 | `article` | `div` | контейнер — контейнер | **0.7** |
| 2 | `header` | `div` | шапка — контейнер | **0.7** |
| 3 | `h2` | `div` | заголовок — контейнер | **0.2** |
| 4 | `figure` | `div` | медиа-обёртка — контейнер | **0.6** |
| 5 | `img` | `img` | совпало точно | **1.0** |
| 6 | `p` | `div` | текст — контейнер | **0.3** |
| 7 | `footer` | `div` | подвал — контейнер | **0.7** |
| 8 | `a` | `a` | совпало точно | **1.0** |

`h2` ↔ `div` — **0.2**: заголовок и контейнер сильно дальше друг от друга, чем `article` / `header` / `footer` ↔ `div` — **0.7**. Одного числа на все близкие пары нет: `0.5` — это `while` ↔ `for`, `0.8` — `if` ↔ `switch`, а в разметке — свои значения у каждой пары.

**Арифметика `structure` (CU).** Наблюдений 9: восемь пар тегов (правила `article~div`, `header~div`, `h2~div`, `figure~div`, `p~div`, `footer~div`, `img`, `a`) и `dom_tree_align` (8 из 8, evidence 1.0):

- `raw% = (0.7 + 0.7 + 0.2 + 0.6 + 1.0 + 0.3 + 0.7 + 1.0 + 1.0) / 9 = 6.5 / 9 = 72.22 %`;
- `mass = 9`; `validity% = (2 + 9) / (2 + 1 + 9) = 91.67 %`; `volume% = 9 / (9 + 2) = 81.82 %`; `conf% = 91.67 · 81.82 / 100 = 75.00 %`;
- `score_cat% = 72.22 · 75.00 / 100 = 54.17 %`; при весе CU `structure` 0.10 вклад — **5.42 п.п.**

Если бы все близкие пары считались одним значением `0.5`, `raw% = (0.5·6 + 1.0·3) / 9 = 66.67 %`, `score_cat% = 50.00 %` (вклад 5.00 п.п.) — одинаковое число стирает разницу между `article` ↔ `div` и `h2` ↔ `div`.

**Что читает FA.** `framework.jsx[].tag` — тег как написан (`article`, `header`, `h2`, `figure`, `p`, `footer`, `img`, `a` против `div`, `img`, `a`). Эквивалентность (`strong` ≡ `b`) и близость (`article` ↔ `div` 0.7, `h2` ↔ `div` 0.2) — нормальная форма, её сравнивает CU; FA судит слой 1 (правило YAML), evidence в FA нет.

### **Пример 5 (FA): `return` — слово или выход**

Одна и та же функция `calcScore` написана дважды (`duplicates.md`). **A** заканчивается одним оператором `return result > 200 ? 200 : result < 0 ? 0 : Math.round(result * 100) / 100;`. **B** — цепочкой `if (result > 200) { return 200; } else if (result < 0) { return 0; } else { return Math.round(result * 100) / 100; }`.

Это два разных вопроса, и отвечают на них два разных слоя.

**Вопрос 1 — сколько выходов у функции?** (нормальная форма, слой 2; его спрашивают UU, CU, EU). Выход — путь, которым функция возвращает значение. У `return` с выбором выходов столько, сколько листьев в выборе:

```
return c ? a : c2 ? b : e;              if (c) { return a; }
         ↑        ↑        ↑                else if (c2) { return b; }
      return a  return b  return e         else { return e; }
      выходов 3                            выходов 3
```

Одно поведение → одно число выходов → **один узел в нормальной форме** (§2.5, K2 и K3). Ни один продукт, сравнивающий поведение, разницы между A и B здесь не видит.

**Вопрос 2 — сколько слов `return` написано?** (слой 1, «как написано»; его спрашивает только правило YAML). Слова — это запись, а не поведение: тернарник пишет выбор без слова `return` в ветвях.

| Вопрос | Ключ FA | Откуда ответ | A (тернарник) | B (`if / else` с `return`) |
| :---- | :---- | :---- | :---- | :---- |
| Функция возвращает значение? | `fa:infer:function.hasReturn` | слой 1 | `true` | `true` |
| Сколько **выходов**? | `fa:infer:function.returnExits` | слой 2: нормальная форма | **3** | **3** |
| Сколько **слов** `return` написано? | `fa:infer:function.returns.count` | слой 1: узлы `ReturnStatement` оригинала | **1** | **3** |
| Сколько выборов значения написано? | `fa:infer:function.select.count` | слой 1: `ConditionalExpression` + `IfStatement` + `SwitchStatement` | **10** (`ternary` 7, `if` 3, `switch` 0) | **8** (`ternary` 0, `if` 7, `switch` 1) |
| Сколько ветвлений осталось в форме? | `fa:infer:function.branchCount` | слой 2: `ir.branches` — то, что не свёрнуто в `SELECT` | **0** | **0** (и `switch`, и все `if` — выбор значения → `SELECT`) |

Слова и выборы слоя 1 сосчитаны по исходнику `duplicates.md` (`return` — 1 и 3; `?` — 7 и 0; `if (` — 3 и 7; `switch (` — 0 и 1). Числа слоя 2 — по правилам §2.5, применённым к каждой развилке исходника:

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 1 | `if (result > 100 && factor >= 1.5) { result = … } else if …` — 4 ветки, каждая присваивает `result` | `switch (true) { case result > 100 && factor >= 1.5: { result = …; break; } … }` — 4 ветки, каждая присваивает `result` и заканчивается `break` | **E** | `SELECT` ×3 (вложенные, K14) + `Assign` ×1 | `SELECT` ×3 (K13) + `Assign` ×1 — тот же выбор значения | 1.0 |
| 2 | `(bonus > 10 ? bonus * 1.2 : bonus * 0.8)` | `if (bonus > 10) { bonusPart = …; } else { bonusPart = …; }` | **E** | `SELECT` ×1 | `SELECT` ×1 (K1, времянка подставлена) | 1.0 |
| 3 | `(penalty < 0 ? … * 0.5 : -penalty * 0.3)` | `if (penalty < 0) { result = …; } else { result = …; }` | **E** | `SELECT` ×1 | `SELECT` ×1 | 1.0 |
| 4 | `(result < 0 ? 0 : result) * (factor > 1 ? factor : 1 / factor)` | `if (result < 0) { safeResult = 0; } else { … }` и `if (factor > 1) { multiplier = …; } else { … }` | **E** | `SELECT` ×2 | `SELECT` ×2 (обе времянки подставлены) | 1.0 |
| 5 | `base > 0 ? base * 0.5 + bonus - penalty : 0` | `if (base > 0) { result = …; } else { result = 0; }` | **E** | `SELECT` ×1 | `SELECT` ×1 | 1.0 |
| 6 | `return result > 200 ? 200 : result < 0 ? 0 : Math.round(…)` | `if (result > 200) { return 200; } else if (result < 0) { return 0; } else { return Math.round(…); }` | **E** | `RETURN` (3 выхода) + `SELECT` ×2 | `RETURN` (3 выхода) + `SELECT` ×2 (K3) | 1.0 |
| 7 | — | `break;` в конце каждой ветки `switch` (×4) | — | — | не шаг: в форме его нет | — |

Итог по форме: у A и у B — **одна и та же нормальная форма**: `VarDecl` ×1, `Assign` ×1 (`result = SELECT`), `SELECT` ×10, `RETURN` с 3 выходами, `BRANCH` — 0. Поведение одно; по записи (слой 1) A и B разные — это видят только правила FA (`returns.count` 1 / 3, `select.count` 10 / 8).

**Отсюда правило.** Правило «у функции не больше одного `return`» (`returns.count > 1`) спрашивает **запись** — и находит B, не находит A. Правило «у функции не больше трёх выходов» (`returnExits > 3`) спрашивает **поведение** — и не находит ни A, ни B. Если перепутать слои, оба ответят неверно: счёт слов из нормальной формы не увидит разницы записи; счёт выходов из слов — увидит разницу там, где поведения одно и то же.



## **6\. Контрольный чек-лист архитектурных инвариантов для CI/CD**

Ниже перечислены 12 автоматически проверяемых критериев соответствия, исключающих возврат к дефектам прежнего документа:

1. **Абсолютная stateless-чистота @md-code/utils:** ноль импортов node:sqlite, better-sqlite3, eslint, ts-morph; ноль упоминаний доменных терминов (cu, eu, uu, fa, finding, report); все двусторонние конвертеры в utils/normalize/ покрыты автономными unit-тестами без ESLint.  
2. **Доменная слепота @md-code/eslint-plugin:** grep -rnE "ruleBit\|yamlHash\|FactCSR\|island_id\|extractors" packages/eslint-plugin/ даёт 0 совпадений; плагин экспортирует стандартный объект ESLint v9 { meta, configs, rules } с управлением областями через files и ignores2.  
3. **Карантин компилятора TypeScript:** единственный импорт ts-morph во всём монорепозитории находится в packages/eslint-plugin/runner/.  
4. **Идентичный каркас всех 4 продуктов:** cu, uu, eu и fa содержат строго одинаковый набор директорий (config, normalize, index, filter, matcher, decision-maker, report) без barrel-файлов index.ts внутри normalize/, filter/ и matcher/7.  
5. **Два доменно-слепых CSR и бинарный снимок:** в RAM загружаются строго PostingCSR и EdgeCSR поверх TypedArray (54.62 МБ ядра / 56.43 МБ с DF-метаданными на 30k файлов4); бинарный index.csr.bin проверяется по csr\_generation\_hash и атомарно пересобирается из SQLite при расхождении4.  
6. **Единая канонизация путей и алиасов:** ни один продукт не читает файлы по сырым путям ОС — все TS-пути, tsconfig paths и aliases из architecture.yaml проходят через @md-code/eslint-plugin/paths до первого обращения к диску.  
7. **Проверка инкрементальной изоляции:** интеграционные тесты подтверждают 0 вызовов NormalizerTap, 0 перестроек CSR и 0 вызовов Match-воркеров при смене весов/порогов/ConfidenceConf в CU/EU/UU, а также 0 вызовов ts-morph при полиси- и индекс-правках architecture.yaml (сценарии 4a и 4b) в FA4.  \n8. **Безопасность SQLite WAL и многопоточности ESLint:** продуктовый запуск ESLint выполняется с \--concurrency=off во избежание клонирования сессии оркестратора6; перед выходом Single-Writer закрывает readonly-воркеры, выполняет PRAGMA wal\_checkpoint(TRUNCATE) с проверкой busy \=== 0 и валидирует файл через PRAGMA quick\_check6.  
8. **Безопасность SQLite WAL и многопоточности ESLint:** продуктовый запуск ESLint выполняется с \--concurrency=off во избежание клонирования сессии оркестратора6; перед выходом Single-Writer закрывает readonly-воркеры, выполняет PRAGMA wal\_checkpoint(TRUNCATE) с проверкой busy \=== 0 и валидирует файл через PRAGMA quick\_check6.  
9. **Общее не имеет префикса и строится один раз:** в DDL таблицы `edges` нет столбца `namespace_id` и он не входит в её первичный ключ; ни один продуктовый тап не возвращает рёбер (`EmittedRecord` не содержит `stream2Edges`); кодек вызывается один раз на файл, а не по разу на продукт; нормализатор сущности лежит в `packages/utils/normalize/ast/`, а не в продукте EU; хеш `l1Normalize` один на все четыре продукта — без namespace, лежит в `run_meta`.  
10. **Группа — класс совпавших пар, одна находка на группу:** decision-maker CU/EU/UU соединяет Union-Find записи каждой пары, вердикт которой `Duplicate` (`union(a, b)` — соединяются **две записи пары**, а не запись с самой собой); класс транзитивного замыкания — это группа. Три и более записей в одном классе (`a = b`, `a = c`, `a = d`) дают **одну** находку `groupOfDuplicates` на первой записи класса с перечислением остальных участников; пары внутри группы отдельными находками не печатаются. Две независимые пары (`a = b`, `c = d`, `a ≠ c`) — две находки `duplicate`, группы нет. `group_id` каждой записи пары — наименьший `record_id` её класса; группа — это группировка находки, а не отдельный вид совпадения.
11. **Частичный дубликат — вложенный кусок:** когда одна запись пары лежит внутри другой (`records.parent_record_id` ведёт от внутренней к внешней — функция, объявленная внутри функции; стиль-блок, объявленный внутри компонента), они не дубликат, а часть и целое. Если при этом нормальная форма внутренней записи совпадает с формой куска той же величины в другой записи, decision-maker ставит на строке внутренней записи находку `duplicatedPart` (одно имя везде — в сообщении ESLint, в markdown-отчёте и на странице; устаревшее `partDuplicate` в листах заменяется им).
12. **EU `values` — реальные наблюдения:** матчер значений EU сравнивает значения членов объектных литералов по значению (числа, строки, булевы — `match` с `x = 1` при равенстве, `x = 1 − |a − b| / max(a, b)` для чисел), чтение через имя без литерала — `unavailable`, у интерфейса без runtime-значений — `notApplicable` (§5 «Пример 3», пара B: `3 == 3`, `250 vs 200`, `true == true`, `timeoutMs → unavailable`). Заглушка «всегда `notApplicable`» — дефект.



#### **Works cited**

1. структура-evidence.md  
2. Configuration Files \- ESLint \- Pluggable JavaScript Linter, [https\://eslint.org/docs/latest/use/configure/configuration-files](https://eslint.org/docs/latest/use/configure/configuration-files)  
3. Create Plugins \- ESLint \- Pluggable JavaScript Linter, [https\://eslint.org/docs/latest/extend/plugins](https://eslint.org/docs/latest/extend/plugins)  
4. unknown\_url  
5. architecture.md  
6. Архитектура\_Поиска\_Дубликатов\_И\_FA.pdf  
7. структура-пакетов.md  
8. Custom Rules \- ESLint \- Pluggable JavaScript Linter, [https\://eslint.org/docs/latest/extend/custom-rules](https://eslint.org/docs/latest/extend/custom-rules)  
9. overview.md  
10. Csstree \- GitHub, [https\://github.com/csstree/csstree](https://github.com/csstree/csstree)  
11. runtime compilation? · tailwindlabs tailwindcss · Discussion \#10752, [https\://github.com/tailwindlabs/tailwindcss/discussions/10752](https://github.com/tailwindlabs/tailwindcss/discussions/10752)  
12. PostCSS \- Transforming styles with JS plugins \- GitHub, [https\://github.com/postcss/postcss](https://github.com/postcss/postcss)  
13. Visual Studio Code Settings Sync Gist · GitHub, [https\://gist.github.com/jacqueslol/82fe6f8ba097397c4ab3e1fdd89b18d1/e3d70ac38e6aaae8175a379e673dd184b32e209b](https://gist.github.com/jacqueslol/82fe6f8ba097397c4ab3e1fdd89b18d1/e3d70ac38e6aaae8175a379e673dd184b32e209b)  
14. Plugin Protocol Reference \- ttsc, [https\://ttsc.dev/docs/development/concepts/protocol/](https://ttsc.dev/docs/development/concepts/protocol/)  
15. Install — fs-safe, [https\://fs-safe.io/install.html](https://fs-safe.io/install.html)  
16. Node.js 2026 New Features: What's Real vs Marketing \| Blog, [https\://wise-hustlers.com/blog/nodejs-2026-whats-actually-new](https://wise-hustlers.com/blog/nodejs-2026-whats-actually-new)  
17. AppThreat/node-sqlite3: SQLite3 bindings for Node.js \- GitHub, [https\://github.com/AppThreat/node-sqlite3](https://github.com/AppThreat/node-sqlite3)  
18. ai-mcp-ticket/docs/research.md at dev \- GitHub, [https\://github.com/gpboyer2/ai-mcp-ticket/blob/dev/docs/research.md](https://github.com/gpboyer2/ai-mcp-ticket/blob/dev/docs/research.md)  
19. dsh-obsidian-math/docs/changelog.md at main \- GitHub, [https\://github.com/maple110011/dsh-obsidian-math/blob/main/docs/changelog.md](https://github.com/maple110011/dsh-obsidian-math/blob/main/docs/changelog.md)  
20. GitHub \- frontops-dev/domino, [https\://github.com/frontops-dev/domino](https://github.com/frontops-dev/domino)  
21. What is the API story for this new codebase? · microsoft typescript-go, [https\://github.com/microsoft/typescript-go/discussions/455](https://github.com/microsoft/typescript-go/discussions/455)  
22. InvertedCSR.md  
23. Pure javascript implementation of Zlib nodejs core module ... \- GitHub, [https\://github.com/kpanuragh/zlib](https://github.com/kpanuragh/zlib)  
24. csso \- node\_modules \- css-tree \- CHANGELOG.md \- GitLab, [https\://gitlab.espol.edu.ec/Kefrhida/Integradora/-/blob/main/node\_modules/csso/node\_modules/css-tree/CHANGELOG.md](https://gitlab.espol.edu.ec/Kefrhida/Integradora/-/blob/main/node_modules/csso/node_modules/css-tree/CHANGELOG.md)  
25. Maximum iteration number exceeded · Issue \#351 \- csstree \- GitHub, [https\://github.com/csstree/csstree/issues/351](https://github.com/csstree/csstree/issues/351)  
26. duplicates.md  
27. sparse Documentation, [https\://sparse.docs.kernel.org/\_/downloads/en/v0.6.3/pdf/](https://sparse.docs.kernel.org/_/downloads/en/v0.6.3/pdf/)  
28. elephc/ROADMAP.md at main \- GitHub, [https\://github.com/illegalstudio/elephc/blob/main/ROADMAP.md](https://github.com/illegalstudio/elephc/blob/main/ROADMAP.md)  
29. Static Single Assignment for Decompilation, [https\://yurichev.com/mirrors/vanEmmerik\_ssa.pdf](https://yurichev.com/mirrors/vanEmmerik_ssa.pdf)  
30. Introduction to Compilers and Language Design \- Prof. Douglas Thain, [https\://dthain.github.io/books/compiler/compilerbook.pdf](https://dthain.github.io/books/compiler/compilerbook.pdf)  
31. New in ESLint v9.34.0: Multithread Linting, [https\://eslint.org/blog/2025/08/multithread-linting/](https://eslint.org/blog/2025/08/multithread-linting/)

[image1]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAANoAAAAVCAYAAAAgo/C6AAAE9klEQVR4Xu2ajZETMQyFtwZaoAZaoAVauBZogQ4ogRLogA7o4BqgAMg3yRt0bySvd7NxEvA347k7r39kSU/7M7csk8lkMplMJpPJU/Lu0iZn3ntHwfTbZBNfTu2jd/7H/PCOgs+n9sk7J48NVZTA3YM1oWFXq8pT1Rnz/dS+Lu2xt4ZztJL/5dS+XRq/Z/QK7ad3XMAf+LQC/3Cdffh5T38J/EbsiOGWPPTYV3nk61dPAsTk8DxicxzNwr+X/gAfTSY0+jjs63K2za+LD8t5jBIGJ/56M+L2EBz2J/GxtUpyxKWz0vgb3zs9ceDczBcSD32cHzsymMf6FAMVBfxX+XcE+A+bsQEBcAZ8WYlBcJ2zMF8+ZZ4LVeLRGK5z5rg+vzOXvQ/3izbF+Y8oNA6L2Cqh4RycERObM1TjbwWBVKuEho+zOxD2+x2wJw5KCCGh0ScfZJBwvh92Z7aNgBgiMmyIeFwzyF3yI4IfOHsUEeu7aPFfnKubTUSF/lAeTWiCa5VwdC3e4kkir2ijwMZKaLrjOfjc7e2JQ7aWaAmNfhcado9+ChAqTh5fzrCW5IxxoQHrUdhAMXGhEQ89TXAty//KtqvINhrFXqERCCUIjs3GjKQlNJJbPlZh4Cdn8HeBtTjoTl/REhoCxWdR3KzVWu+WcGfJ4ts6g9DTDj8lJHwTi5BEhJ/jHoxRwVHc3O+teO4m22gUe4QWqxCOZpxu9apmo1kLDMHlOonOGGz3uwusxYFK7OKMtJJUgpfvVNm94o+islX9HvcIPtD7KHGneDDP4y9BSpScN8aoenWSrw4tQtlGo9gjNCU1LSYrTsmeyUewJjS9vMtuhOdJAa046KW9RZW8IoqtZW9Etm9pWRFxKlvV73F3othoVdGIYmO824ZQaRHNacVjM1sW5HA4oKdlieRcK7SIkojqVnG0/UI2VYmrz/rY+Lr8Dbrv0YrDy9I+G1TJC/pKiw0x+eIXzJFUtvYITUUHf9AkOPqi2PAZfayldWn0C+WNYsF8xehQ37BgK8ARPfb0NCrMGnuEpq9LbrOSvbXv0faLltC0pyCQSnTfw88U8STKYH6WvMzTZ3TB70ooF/wIZKufSf0e9whjoq/JCc1TMWK+P+FIlP4BCLHhX8Vd4sviuZssaUexR2iQ2dwjtFvREhrJ7I8roPNF/EyCROo5VyW0lyV/7JQAM7sjnG9La71Hiiq+1RlE9hlfqEiCf8YXipXvG6lsu4osaUexV2gkXVaVYkUbiYKXJWz2XgDMebW+Kg6si1jWqJIUn2RCA+a01iah2X9L67lDKl4eX+yJtrJ/HKMPGJnQ2FuPe+RIJjRgvooBvmHPWBxYw2NzNc8oNCV2DChO9UeFUbSEhl2Zf0kEH5+Ng0okTiU0fThwX+K/e/kMSOboA+zA/ih8/OQFFH+47/RupTMi5OxsEpaQz5RLEnJWHDejxMjaSDKh6eDe3LEksAIlkfVU0iNRMfAWA0mg+Vu20vg7q7aZ0DjT2ku5768WfUvy4iPWks9I2NE+i0jo2KP3JD8rdnKWmPj6sIO/5FPmRoGC8oKfjGFt5kTxsW7MI373dZ6eTGhboFJToXCMV65Hg+TAVlr1DpMJzf/l6hrwEYmlxH4EsIn44ZetoscvnKUVf3zNdcZV6z9THu3iWqH9a2RC631snExKptDe4kLjrpM9Yk4enD9rGAanj0ZRHgAAAABJRU5ErkJggg==>

[image2]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIAAAAVCAYAAAAElr0/AAABYUlEQVR4Xu2WCxHCMAyGqwELaMACFrCABSzgAAlIwAEOcIABBEC/WwOh1zVhZce423eX47FuSf48IISZmZl/ZhltHW2TXoVFtJX6PFkI+hztFu0YbZ9e+Y7kLunMpDlEu4cueJTXEDzXsFHBMc60oaAXVCfIbX5BQTWwUZBWOIVOSW3eFtiFVyVq4IeqmaAgijBgeWlLcFZ6dyj4YR4wyye+quLwAA5hJEHWVgnZHJxvhSpQDY/SVcFIgqDpUeEa7KHi/DfWIL7xhYBNyJDpstKz1oNlDdbMahWQTeQ52wul4iEM6qfQ09KOfWaJAd6VSgv2dgCqebZFCQJtUjGBIJ5EqvMoiZQ2QXWwQrexaMFWpLVr1eNM7fpz9eUByW+Dpbi5Dh1IDMxcyR9JIJoJmbKlWH+0GMHxvvTQHFnbrRuMe0lE/78iBu+cvYGyQ4PhXvljp82lpAL/dAc2NJaZn/MATJBhDo7MqaMAAAAASUVORK5CYII=>

[image3]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADcAAAAVCAYAAADiv3Z7AAAB3klEQVR4Xu3Wa00DURAF4NWABTRgAQtYwAIWcIAEJOAABzjAAAJgv9KTTid3u8n+IUt6kknvY+68Z7bTdMUVV/wlbmd6mOl+ppvjmfXu8TLTx0zPR8r6qzLtEZz4nE7ZAmsOfpezXYJjHOy4m/6Bcxx474dHcHzXSPk9TeelCbLXYfDgle3RGzCYco8/wGtIIbIzxCoPVB3uN8NjzoU4a8B0hfA4/Q4Zihko4/ZxML3qvXuyZd87sE8w32Z6nU4yog9v3pCBH99mxIjqJIpRQFEyHDDQWQxjaC/xvKufFfsEJdPZmhzndQak96stm0AQ42N0jajoOetTNfcxYjSckqm670EAGe+BgCW5qxj1FRBWM8UY+yWEf2SE8/p2ybnoEMh8c0ObMqckRpCVauyac4Jwybn6h2DJuVRMz9xmEDYaHuAuEUvJ9Ezbh0bOJUh1KCw5R5e7PiHJqGd0JaOd9wyEpaErZKJOwjR7N0q0a1/2fzuRUwO45BywpdtTncjEdU/2kpwDMp0YlVr363yUJcLw4uNY7wUZptyve/yRk76sNMp0ghQZ4XHHrpStgC1V3QG1vq0TpZ7JCgLX+sL9RcUroJ+Makc+K/8SKqAPwIs9tzcoWb2mHVRZb50DfgDnKaTdvzfhhgAAAABJRU5ErkJggg==>

[image4]: <data:image/png;base64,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>

[image5]: <data:image/png;base64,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>

[image6]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFYAAAAVCAYAAADcmhk1AAACNklEQVR4Xu2YYVHEMBCFowELaMACFrBwFrCAAyQgAQc4wAEGEAD9pn0zO8tuetuWXn/0m8kAfdck+7Kb5Gjt5OTk5GQhd0N78A9P1vM8tJ+h3XvB893GD9qmFfEaf6vDi9O+pudH4r39jQ1jMu1p0ojRa4r7Y2if0++zvLTxZX56pGGkh8EwdHb1bshjG+ePIR5pb16YIDY+Y8m8COkZ+9pyjWd+4KPRM5YMzTTe8zFTyVQt++xVaHDfER1oO/AaWUo57QULvJTMPJ71NG8g20iW3SFZSfB3lrFoe24Ba8Zj/v4MoJwVmzcWLSp3EqlUoVG5kPYEE5nOszUZtATms7RCmD9NkImK1ZtuNU/JVNApaDskCJ5HpkdlsgcsZpRJc2CcNZbq0w3Am84YZQN7WPPsxu2NJTBdWdZABtJ3tXHVIfjKwjJ3mcd7NvOtsf9ybtgBfEbK2F6ZVCEA+qq2rzYeqJWtiPeIgYVhS7PfnKSBqnRTZCzZeEm0W1+vMAQjqsHLPGLzB7Q0YvMH9CZogKgUZCyf6cHENcFKqV4D/bENLOlX93Sy3b+vuEv30wq2XDxMCK2XKQStTGeSUT9riCrpWnpfgMhgtLm+OeyUNKV/wmCsLxOB1tvTGMxm89amwtXfzwOYH8kRgTbXN7HLGyo6WqAUViQrBVYz0wBTS4MtoFctc5BhWZaRBJkG6Hab4LM9LzaFVdS9EBh8jRFHwlfjrui0ZnWZyBb33KNALHYbJFu7W90vumjOf8A6iIsAAAAASUVORK5CYII=>

[image7]: <data:image/png;base64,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>

[image8]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAE4AAAAVCAYAAADo49gpAAAB5klEQVR4Xu2YgVHDMAxFPQMrMENXYAVW6Aqs0A0YgRHYgA3YgAU6APhd+u+EsB05CU0DeXe6Nqkt+3/LTiClnZ2dnck8XOLe/3AF1hx7Nh85TmkQcG0Y9+XyuTne/I3MXY6nHK85nnMcvv/cDRVFvhIs2J8wDtPe01AJfEfYOcfRNgogQzD/M/0cR6xqHCuq80KB6AheECLYvhZMw7xoTmAOVBnVenPGIUjVweA2ogeuF4Rp/h7iEN9bdWJR4+jARLSKrIy9HgOzOH+i7WtYQZhdEinjugQaSjlF2DiEkoQyJtgCqhg+awNY6BcaLIAdr2aQ7kfmVqLVN2wcVUJjYZPy3Z8vJdieS7EZ46gqoa2hR7UO0xb0YRIM2IoomzHOckxD0jGzLAxEVTKRVkx5OMggdoXl5ozjHYczrpff2qpQElmrxCilnCJkHA8GtiqVBpiGeSKUJA05eqq0hRfEovh7Mu7R3KOio3OYbZwmgPDSKka3mM65SNsxvCAW1b/ssnU5Hiy0iR4zs41DKAPSkESapK4jkxC0pTroO8fAkiAWltxUGPmZo58bv/uFt6gwSmEJGQf6+6923Qvms90xwIYXWqNkHNAfQZhXe8kOi26wRI5VqBkXYYn/nPw74zDMPtimMmrcF4Ihq/pih28QAAAAAElFTkSuQmCC>

[image9]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGgAAAAVCAYAAACqoKu+AAAC3klEQVR4Xu2XjY0TMRCFUwMtUMO1QAu0QAu0cB1QAiXQAR3QAQ1QAOTj9pOenryJLlmTPbFPsuJdz3p+3szYOZ0OPAIfz+NDvzywH3w9j6d+eeDAgSugap6X8d8B59/1yx3h/Xl8Xua/c2EmOOjop19OLwcfMEPMEucYOAPfTy8OM/Z88JpA2Pij1qYAhT/jmbkkMJewTzGfBXTsnSBBspLQ04ESiLBCmBMowDOVpdxsQMxbIYiKn52wfwEBKBuBSiJgVJl9dybeEkHYedNZCasjZvPsIODK8JstDrkMEOTRa2ecPTiIfshX74gg5KhqKprfUWA8vJHhN2Xye0b/d1G3w/V+L5jfdP5QDRjHx9mS7O0G+dfyLDD62/LbrYxvWdsa7Isd6MNhfr0oZDA8I7GN9/iIf0mAe+E7MuzDszLIM1gjIVizdQO+V7c2+d5YmajoIB6svQo6CXAog4oxKBIoGV0R16pklLH3gKCjHzsS2N8EEZRuwRlgZHsvfO+ETP9N2K4kiU2wl/agAxtHHeoqUIpCnU+GmzDQhmwFAoe+S6QiM+rhVEkSRCB49qovCKSkjfZinsnGPNcltfeVOGPHNze1skswCzXIgz4zjLUmbCvYEjo7E7aTRhPkM/KeHznA2l4J/EXearTCmiCA/ZIPUV3ld4PszZYwKmfeZYVtib5kjLAW1CbIVjwKpFjbS2APQc+LzloFARMcWfbuKr8brVinE2TQ5opfAdtSn3lNkNVP0BommAHtirXd954gCeq91UmMpnSZvIUAM0xCMK6N+tcwqzuDbT15CGMrsklA+uBe2TUAe7FmFeaeksZvfweM2U2XgWsgsyQJIzHQ3uu7R1aP8PpMNRkoCWJk4FhX1pE+sBfyyCDLPlYYcqyZEMSANWSQHyUr66xNBVmWLcSS3xvSLuy9ZGP71Lh0/l1aa0BQV/eBB8ILgcnBfA9d5sACKoa2ynHAfNT27sIf6lb1VvOdtskAAAAASUVORK5CYII=>

[image10]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFsAAAAVCAYAAAApZJKFAAACZUlEQVR4Xu2YAU0EMRBFqwELaMACFrCABSzgAAlIwAEOcHAGEAD34H5Shj/d7vYod8m9ZAN0dzszv7/TDaVcuHDhwslxHQcqbuLAGUOdV3FwJoj5FAcPPO+v+zh4BiAoed8dfq/HX8PYVBDUufeh5ItwyiAyNSH04/56Lz937u3+eqv+nooLTHIk+W8O2AgCI3QNTo6m4RkWYiq4wAUlmZj0X0IOOG4EtYgIY7EWdvJ0M70UfziSCC6ZxTHEpu3FnBHzo/hzZ1f8+CKslDsQWvCcayHMQYJLbImZcQyx5WrMw1zkhKOd24F7mK0bbR1eqg8EHXgK7MAJbmWZwy2CGImZMSo2OZEPOWAUXbg3MwIxud+FnBn7EUE1CQeD+9IA3nWJtNwwGjNjVGwWHfMAsTUXObkzCTBazw7+goJ5OArG5IzjsMyh3Mu2EEJnYo/EBN5DiHgxL2LF8d4FyBaYvLJamLtLbIriQSeYCieIaxNAcvEwEZnYozGBmJq/vnAgixTHudwBHnH5AouYLX632HrQbRGKVeEZWQKgIiOjMVuMtBGdIQ7qdOaA1WK7BFv3gPHYc2twvUu+NW/rXg8jYmu3RJZy0m5chNXkC0CHgmBiAiuI+8cLQrv+JpiTuSMjMZcYERtzxMM+O8hrWv38FyS3K9/B9CI/FUjtIBbeaiGgzyfXK7fGXGJEbOLRxojPPBI/O5ME7/HsKkjSOZXxWDRJuZ4bQdDo4Jo1MXvYKjax6p6snbUE72EoV8PRILGeZOSUWfSKFMG9LVNkUF93C9mCtnovPLvFbTOhDax1Jzqwc7ve+wTle8M/vr1yXQAAAABJRU5ErkJggg==>

[image11]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOEAAAAVCAYAAACwsIl1AAAEJklEQVR4Xu2ai7HTMBBFXQMtUAMt0AIt0AIt0AElUAId0AEdvAYoAHImufOWy8qyHMtO/HRmNLFlWb/dq5WSTNNg8Bh89oxO7NXOYPB0fPWMO/l0SS+X9N3yt25nMDgNPcTxY/o/8vVoZzA4BT3E8fuS3ltej3YGg1Pg4nh3y/s2XaPZx38fV/kwXUWoOrgHb2fQCIbxlW0PZMBBP6I4sPOv6XXeuW4Vz5fp+h51IWDOh9BazyDAZP6c+goCgWf1Yzg/Wwy2JYqDa85zAgHJLgiK56WkiBnPg+T9uV0PEd4Bk8o3Xj3AMBiJxNYlgwWgV/trYbU/YmfQgygO5pqxAeNjW9lKPA8qKsIQ4UpY0TBMT7RaloQmZyAiHwlOxEJBdKC/rWelR8VFqHHJ9tgl26WUUOQDBCi7DhGuBIfrvR1UNJwTGdH4aCPSPg6FEM8qQsbH73vaYiJC/72vBvNDBOS96DtH2+8pYfWriWMLMLS2LCUwpg74R6NF44wihGjvtbbPturezsOBQXE0DRoBxPsjYEWrbUWZ7NbtiqPzIHWUzlrkUe6edrbi7CLsxV7tNKNvHnE+EmcfbQf4rImgJ7Rd+rIE6KP2/PSV1HqQ13mQKKftHnVk50PK9d4aL2GIcB17tdMMTh6NiXElPDnnUUgYGfTbvyyhfG1b6ciho7gQczbuuf4ILWotKRP8HGcTYbbz6MFe7TQTD73acukrYj6P3H7Rl8zpdVb0KJnl1UAELly+hKEuh7JZf/amVYSUW5qWHD9oe6TXtClEAyo9UngR+pI5PQuH9xMHIq81qvCOC5eIl03uM4qQhdUj71xqnb/BxhABSmcqnmEkHF/nRYmAe54hYlBZwKh6RmTF4Smf1eOUREh93k/qpvySlVxkwtVugDE4tJv1x/HoUkut26QWEZ6FOO/ysxr4Vcm35p5F1BZ+1WWBouL4WwqOHZ0PI8fBY3htVXknlo0OSr0xkpD/cssHrvUuA/PtoCA/c3ryJXLBveqJ/Sr9HQ0YnzuzxJw5eGlRiDBGyrSkUv9K8E6pj2eE8cax1mwgtMhl+DMdQXxBjG3hG5sLUU6IEHUdG8WxY6ei4fmMQvAo4SL0srGeWDbCxGQRif5G4bIgaBz6YkSwsPAsc3QtFppY7ilPtM54FMd/SyLE/9wHeogQ/3gJ98LbKgWM1ejvWBIJzhzv3XH3FiErTzYxiIXJQCwIj08SZTFYnFzK+eISYcyKuHwq0jvqZ8t2d2uYN/rgqTS2M4BdPfosHa8LLeLPsHv2zxxvi/7gM5uCU8XO+H1kqQh1rhJrRVj7gZz8GKm59u0E0IZPZmRuzILJ9xX5rcN8aLFmfnW+x6G5jzsK8uPvz1rMcGjyZB9dyx4sjL7wuS0Rqd6Li6gLLeLPGAsp9gW8Ld7JxLqKv4qqm/uoYNmVAAAAAElFTkSuQmCC>

[image12]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAAVCAYAAADByOXrAAAC+ElEQVR4Xu2av23cMBSHWSQLpEjhLkgZBDBgZIMglas07ly78ADxCt7AI3iEbOANsoEXyAA2P+h+uIcHUn+ouxOl4wc86HSkKFr89EheEkJjSX7sAu5sQWWobzX3sVHAr13Aoy2oDPWt5j42CmgCNhalCdhYlD4BOf8X4yXG37BfK86FdmhPbfv7pmgCbpScgE8x3mJ8DV05nw8x+LT3P8bz7hwBaXuIJuBGyQmIJK/mnDqfQifQQ+gymIfr+wK4FuG0m6U9uwunHlJyL0tKwJvQtUf9Q2Xns4KHxwAsSU5AJLECehj0EriHFdCC9GCFFSkBJR79L+3P2cEDZHpjcBkIDf5S5AQkw2kKBo5+8EtAGNrVFAy0S/u6F8/HC5oSUPXJhLa9Rg88QB6Y1li1CsgUiIRkJWTz01ypgIBcvIDahPAsBPew5yIlINBP5PNTdmMATUW1CjjEHAFzIJ8yn38uKQGRjmUMR1+/GBqiEzJandqa4WsVUFMxGcxPk3NRpiV82ykByZSqn8qak0AwGsJoQlt1bsjxGG/ckqxVwKVICXhQMNgOBoMj6YZ2ZDl4ixC5pNN6IaYEa7ux1CIgf6dml6V35H3YzdBRsLsYbsLgkAmBY+nvPAx0iYDHZqqAylRjYsxyhXtvNWZD5qKhUuksWxCQF9Jn276YkokbCbT9T0GZHjKfJalEYyrnyBZf3+s7HcfiM8tQTJkepghYE99i3IduVvpTUcxCv+WQ+QD5kEswSBKHugwcdREKEfms+vpsxbRtScQhuI+kHhtTMvYaBfwQ4zbGd1+wdhgEBgMJ9VnCARnPZhfK7TrHSsX11Ldlti3Kc9n1lKxRwMsY1zE++4K1g1zarSIPWcye+8ziF5pc/xr2/zBt10ApAf31p4T++UWzf+Fq5GOM3zGufMEJwQs5MWajNQn/a7Y/t3iBEI5IrcFsdgT+CJshG+P4EuNnjIvdOePDC8+z5ZhD9VgG+Xpcq/WzfQGpx3jyPeOlBNT3nxWKeQdtXDEuxGSFiQAAAABJRU5ErkJggg==>

[image13]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFgAAAAVCAYAAADCUymGAAACNElEQVR4Xu2XDVEDMRCFowELaMACFrBQC1jAARKQgAMc4KAGKgDum+Mxy+uGTWk7PeDezE7v0mxu92V/ktZWrFgxjvtJrn1wxfHYTPI0ydskt/bfihPiXxN81eYUfp7kcZKbr393cdfmCFXq88s7446lEKyMQjI7M8AH/IgX+EKXsRJMfm3zB3mGhF2bDanw0GbiorBWtkFLIBgfsY9AQOR3Bex2P+FoaIMgaWtjkMsCEP4dpPvyIexoT+fSBIuk2Gh5HrFLQSc/yfLhhi2CImRMFcUQjIxgxJFzQo3WwVgVxdjtHA1BO+jKIrgi7zcRTCD1CHb/HT8muEekxqtF0aMxIsylpnldYi1FD/OqrDgXev4wnhEfgQ+q1/LTOUtxKoJVd2lu6B1LIrVc9W5EsKFCz59RgskA1V385b0qLUcTzAe9qaFDQ1gaev6MEIyP3tR0gspOTJ8QkXTFbDwzqAI66F6y3mbAJlLbMUJwBhHswbmHjMheZEewo0Sqp+cpCGZt9A+RCrLLkfnvYGM8K4cJRtk/IIJjw8LpmA6a0yPYS8ch4Ls6oYzIyI2KLO0RHDNYl60I5vQI9qa+h03bv1TwwW14B8xhwXhdZHOino59XnKWgOxSATmMxfpKwDAWN42g8VoLP1nJSaErpCIHMn1BpUk0hjk6siB8tOysF4SCid/4HKFIj5FJEEEy/+Enzx5cJSALZRY+RJG5GMmO+6YsEQQItmKznwwqKAC9hKxY8QfxDn/V0nwFR7mwAAAAAElFTkSuQmCC>

[image14]: <data:image/png;base64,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>

[image15]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKUAAAASCAYAAAA65B4XAAACoklEQVR4Xu2ZDXHcMBBGhSEUiiEUQqEUjkIolEEhFEIYlEEZHIECaO+N75vZbCRLWitne6I3s+N/aVf7SbLslCaTyWQymUwmk8nkC/DtZq/+5AO53OzX3b67ayWe0+IzW3hKy7N7xEH7/bjZ7/sWX1qxseO7f/ZIcX46L2lpwLeb/UtLg+4ByfiTlsRi7HOuBv7jt7W/qV3Uo0As1CuRsOVYIlqDOMkBsSBOniN+K8yjxPkQCFY9cKsoJfBe1OCIUbDPOa6twXWSg9/Yz/S+nB6i/gN1+07Eca09EeE1vfeZc8RuyxsZ56nYS5Q0PnV7fGJyUOcWny1R/9WB/LMc+87m0T3MVBaNhmJknKdiL1EyUpREWfNnZLKi/mtk889KcGujPTMU/lOGZYryTosI1ogmtVSvT0wO6tT7J2WwH/EBov6XxKfzvWXmXqVGxnkqfEP0Ek1qqd5WUTLSaopkccBxbdrPEfV/tCiZyv0iKRon99G2PXaoxVNJHDloJG8smGgkfx7znzgspXpbREm5/p1NYlhb+Xr/tvg/UpSX9FGQEI3z9JTE4aFxfO/CmFKumfO13ke9POtpEWWOmhhG+6/6/D01Pzz6rNQqst7yT0mrKEswUkQaiDpz4mvxByGRSEs0WVH/eS5XX2kEzYEQ6RBWkBezvyVOP+rXzI/Iu9IigjWiSeWbW0mUXBNMYT7B3FNKlh+5akT9x6+cOOSHnfoRnU+6Rm7/imBnj2iclMl9PdY6Uj+EvUSZ+1BOQ3POJlB/neyvNfz1jXhN+deBGlH/IfehXKtloVW1FRei4T7Mvi7oWIyM8/CQCBoqZ71sSSpTFclia/ctGlHtyKDVJdeoWwn1o04LW/yXuOg4lMPW+0EH0y9EQX2+3WXWl5FxHpb/vNIwGFvjtJEAAAAASUVORK5CYII=>
