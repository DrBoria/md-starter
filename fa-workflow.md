# FA: `PromoBox.tsx` и `PromoPanel.tsx` от исходника до verdict

Разберём сквозной прогон **follow-architecture (FA)** на компонентах из `duplicates.md`: что файл написал, во что превращается каждая строка, где лежат данные на каждом шаге и кто их читает.

FA не сравнивает пары и не считает сходство. Он отвечает на вопрос «нарушает ли **этот** файл правило из `architecture.yaml`». Поэтому здесь нет `evidence`, порога и Union-Find: правило либо совпало, либо нет, а Decision Maker только группирует verdict (`dedupeBy`) и ставит серьёзность.

Имена полей записи — это пути, которые читает `architecture.yaml`. Числовых хешей здесь нет: ключи показаны строками, из которых они получаются.

Слово «кусок» — из самого `architecture.yaml`: «An entity describes a PIECE of code — a function, a binding, a type». Запись FA — это файл, разложенный на куски, и у каждого куска есть ровно то, что в нём прочитали ридеры.

#### Где что лежит: кэши, слои, три места

Всё, что появляется в разборе, лежит в **одном кэше** — директории `node_modules/.cache/md-code/` с двумя файлами, `index.sqlite` и `index.csr.bin` (документ §2.1), — кроме того, что живёт один прогон в памяти. Кэш делится на **слои L0–L4** (документ §3.1; полное определение — в разделе «Тёплый прогон»): каждый слой — ступень конвейера и её результат.

| Место | Кэш / слой | Что это физически | Что там лежит | Кто пишет | Кто читает |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Поток 1** — записи | кэш `index.sqlite`, слой **L1** (нормализация) | таблица `record_blobs`; каждая запись — блоб `msgpackr` + `zstd` | **проекции одной нормальной формы** — по одной на продукт под своим `namespace_id`: у FA — куски, их поля, литералы | кодек считает форму один раз на запись; тап FA берёт из неё свою проекцию; один проход на батч | правило (`runSaga`), когда маска отобрало запись — через `readBlob(recordId)`; читается по одной, целиком в память не грузится |
| **Поток 2** — индекс | кэш `index.csr.bin`, слой **L2** (индекс) | `PostingCSR`: TypedArray в памяти, снятый с диска | только **ключи → номера записей**. Самих строк и значений здесь нет | тап эмитит ключи; плагин собирает CSR и пишет снимок | маски BitSet (`runSaga`) |
| **Поток 2** — отношения | кэш `index.csr.bin`, слой **L2** | `EdgeCSR`: тот же снимок | **отношения между кусками**, восемь видов (§2.5) | плагин | все четыре продукта, каждый своё (§2.5) |
| **Кэш файлов** | слой **L0** (файловый, плагина) | таблица `files` в `index.sqlite` | `content_hash`, `exported_api_hash`, `mtime_ms`, `size_bytes` каждого файла | плагин (`rule/session.ts`) | тёплый прогон: решил, что устарело |
| **Кэш решений** | слои **L3** (фильтр и матчер), **L4** (политика) | `match_cache`, `verdicts_cache` в `index.sqlite` | готовые match и verdict — **у CU/UU/EU** | их `runSaga` | тёплый прогон при `CACHE_HIT` |
| **Только память** | не кэш: один прогон | объекты на время `runSaga` | сущности, `resolution`, маски BitSet, остаточные проверки, **verdict FA** | `runSaga` FA | Decision Maker → `SagaOutput` |

У FA нет своих строк в `match_cache` / `verdicts_cache`: он не сравнивает пары, и его match считаются каждый прогон заново (стадия 5).

Правило: **Поток 2 отвечает «где искать», Поток 1 — «что там написано».** Ни одно значение не дублируется в оба места.

На каждом шаге ниже первая строка — **Кэш**: что этот шаг читает из кэша и что в него пишет.

#### Структуры хранения

Те же, что в едином документе (§2.1): одиннадцать таблиц в `index.sqlite` и два TypedArray-представления в `index.csr.bin`. Других структур нет. Здесь — какие из них трогает FA и что в них лежит для `PromoBox` (201), `PromoPanel` (202), `PromoTag` (203) и темы `promo.ts` (204).

**`index.sqlite` — таблицы:**

| # | Таблица | Ключ | Что лежит для FA | 201 | 202 | 203 | 204 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2 | `namespaces` | `namespace_id` | продукт `fa` | 1 строка | | | |
| 3 | `layer_versions` | `namespace_id` | продуктовые хеши L2–L4 FA; `l1Normalize` — общий, один на всех, в `run_meta` | 1 строка | | | |
| 4 | `files` | `file_id` | хеши файлов | `PromoBox.tsx` | `PromoPanel.tsx` | `PromoTag.tsx` | `promo.ts` |
| 5 | `records` | `record_id` | описатель каждой записи | `PromoBox`, `Section`, `Title`, `Row`, `Label`, `TrackButton` — 6 записей | `PromoPanel` | `PromoTag`, `Label` | `promoTheme` |
| 6 | `record_blobs` | `record_id` | тело записи: `imports`, `exports`, `kind`, `location`, `framework.*` | блоки каждого куска | | | |
| 7 | `posting_dict` | `feature_id` | ключи `fa:infer:*` и `fa:entity:*` — собраны компилятором из YAML | по одному `feature_id` на ключ | | | |
| 8 | `postings` | `namespace_id`, `feature_id`, `record_id` | ключ → запись → кратность | `…literals.any.kind=dimension` → 201, count 7 | `…tailwind.classes.any.known=true` → 202, count 12 | `…pieces.where.kind=expr` → 203, count 3 | |
| 9 | `edges` | `src_file_id`, `src_record_id`, `dst_file_id` (NULL — цель вне репозитория), `target_symbol`, `edge_kind`, `subkind`, `flags`; **без `namespace_id`** | отношения между кусками — общие, одно ребро на все продукты (единый документ §4.3): `edge_kind` — одно из восьми, `subkind` — подвид | 201 → `atoms/Badge/index.tsx#Badge`, `call`, подвид `framework` | то же ребро, а не вторая копия | — | — |
| 10 | `match_cache` | `namespace_id`, `l3_match_hash`, `record_a`, `record_b` | **FA не пишет** — он не сравнивает пары | — | — | — | — |
| 11 | `verdicts_cache` | `namespace_id`, `l4_policy_hash`, `record_a`, `record_b` | **FA не пишет** — verdict живёт один прогон | — | — | — | — |

**`index.csr.bin` — TypedArray (снимок таблиц 7–9):**

| Представление | Поле | Тип | Длина | Для FA |
| :--- | :--- | :--- | :--- | :--- |
| `PostingCsrView` | `keyHashes` | `BigUint64Array` | `featureCount` | `blake2b64` каждой строки `fa:infer:*` |
| | `offsets` | `Uint32Array` | `featureCount + 1` | `[0, 2, 3, 4, 6, 7, 8, 9]` — 7 ключей, 8 границ |
| | `recordIds` | `Uint32Array` | `postingCount` | `[201, 203, 201, 201, 201, 203, 202, 203, 201]` |
| | `counts` | `Uint16Array` | `postingCount` | `[5, 1, 7, 3, 2, 1, 12, 3, 5]` |
| | `dfRanks` | `Uint32Array` | `featureCount` | ранг редкости ключа |
| | `stopFlags` | `Uint8Array` | `featureCount` | 1 = ключ слишком частый |
| `EdgeCsrView` | `fwdOffsets` | `Uint32Array` | `nodeCount + 1` | границы прямых отношений куска (src-узел → его исходящие) |
| | `dstNodeIds` | `Uint32Array` | `edgeCount` | файл `Badge/index.tsx` — цель обоих рёбер |
| | `edgeMeta` | `Uint32Array` | `edgeCount` | `edge_kind` = отношение (`call` для `PromoBox → Badge`), `subkind` (`framework`), `flags` — в одном слове; `namespace_id` в нём нет — ребро общее |
| | `labelIds` | `Uint32Array` | `edgeCount` | индекс строки `Badge` в `labelTable` |
| | `revOffsets`, `revSrcIds`, `revEdgeIdx` | `Uint32Array` | `nodeCount + 1`, `edgeCount` | обратные отношения: кто вызывает `Badge` отношением `call` — 201 и 202 |

Индекс FA читается масками BitSet: один ключ `fa:infer:*` → один срез `PostingCsrView` → одна маска. Запись читается из `record_blobs` через `readBlob(recordId)` только для тех записей, которые назвала маска.

---
### Исходные данные

**1. `packages/components/molecules/PromoBox/PromoBox.tsx` (`record_id = 201`) — styled-components**

```tsx
import styled from "styled-components";
import { Badge } from "@md-code/components/atoms/Badge";

const Section = styled.section`
  padding: 18px;
  background: #f0f0f0;
  border-radius: 8px;
`;

const Title = styled.h2`
  font-size: 17px;
  color: #1a1a1a;
  letter-spacing: 0.4px;
`;

const Row = styled.div`
  display: flex;
  gap: 14px;
  box-shadow: 0 1px 3px #00000020;
`;

const Label = styled.span`
  cursor: pointer;
  opacity: 0.85;
`;

const TrackButton = styled.button`
  cursor: pointer;
`;

export const PromoBox = () => (
  <Section onMouseEnter={open}>
    <Title>Weekly deal</Title>
    <Row>
      <Badge tone="muted" count={2} />
      <Label>Ends soon</Label>
    </Row>
    <TrackButton type="button" aria-pressed={active} onClick={toggle}>
      Track
    </TrackButton>
  </Section>
);
```

**2. `packages/components/molecules/PromoPanel/PromoPanel.tsx` (`record_id = 202`) — Tailwind**

```tsx
import { Badge } from "@md-code/components/atoms/Badge";

export const PromoPanel = () => (
  <section className="p-[14px] bg-[#fafafa] rounded-[5px]" onMouseEnter={open}>
    <h2 className="text-[19px] text-[#0d0d0d] tracking-[0.6px]">Monthly offer</h2>
    <div className="flex gap-[10px] shadow-[0_1px_2px_#00000018]">
      <Badge tone="muted" count={2} />
      <span className="cursor-pointer opacity-95">Starts now</span>
    </div>
    <button type="button" aria-pressed={active} onClick={toggle} className="cursor-pointer">
      Save
    </button>
  </section>
);
```

**3. `packages/components/molecules/PromoTag/PromoTag.tsx` (`record_id = 203`) — три прочтения одного значения**

```tsx
import styled from "styled-components";

const fontSize = "16px";

// The tag's label: the rhythm's own content offset, doubled by the generator.
const Label = styled.span`
  font-size: ${fontSize};
  padding: calc(${({ theme }) => theme.offsets.elementContent} * 11);
  gap: ${({ theme }) => theme.offsets.tagGap};
`;

export const PromoTag = () => <Label>New</Label>;
```

**4. `packages/styles/themes/promo.ts` (`record_id = 204`) — тема без одного пути**

```ts
export const promoTheme = {
  colors: { section: "#ffffff", sectionContent: "#1a1a1a" },
  offsets: { elementContent: 11 },
};
```

В `duplicates.md` у `<Badge />` нет импорта. Здесь он добавлен таким, каким его называет «Пример 1» единого документа.

---

### Стадия 1. normalize — что файл написал → запись FA (Поток 1)

**Кэш.** Читает: `files` (слой L0) — чтобы узнать, какие файлы изменились; на холодном прогоне — ничего. Пишет: `record_blobs` в `index.sqlite` (слой L1, кэш `index.sqlite`) — по одной строке на запись: проекция нормальной формы для FA, сжатая `msgpackr` + `zstd`.

Один проход `ts-morph` по файлу. Дальше — **две разные работы, и делает их не один и тот же участник** (единый документ §1.2, §2.3, §2.6):

- **общий слой строит кодек `@md-code/utils/normalize/` — один раз на файл, до любого продукта**: слой 1 (как написано) и слой 2 (нормальная форма) каждого куска **и отношения куска** (`import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`). У результата нет префикса и нет `namespace_id` — он один и тот же для CU, UU, EU и FA. Вызывает кодек IndexRunner плагина, не тап.
- **продуктовый слой строит тап FA — проекцию готовой формы под вопрос `architecture.yaml`** (слой 3), и только её. Тап не парсит, не нормализует и отношений не считает: он берёт куски из `NormalizedFile` и выбирает из них то, о чём спрашивают правила.

1. **Слой 1 — как написано.** Читается синтаксис: импорты, экспорты, объявление и его вид (`ts.SyntaxKind`). Не-TS виды исходника (разметка компонента, стили, тесты) читаются в их диалекте — и всё это попадает в **одно пространство полей записи** `framework.*`, так велит первая строка `architecture.yaml`:

   > Every non-TypeScript reader writes into ONE namespace, `framework.*`.

   Это не «индекс по фреймворку» и не отдельные таблицы для React, Vue или Angular: одна запись, один набор полей, какими бы ни были исходники. Какой кодек разметки работает — решает конфигурация продукта, а не запись: в этом репозитории он один — React. Второй `architecture.yaml` (у `md-prettify`) не читает `framework.*` вообще — там все правила синтаксические.
2. **Слой 2 — нормальная форма и отношения.** Один stateless-кодек на вид исходника считает форму **один раз на файл**: тело функции — `ts-canonical-ir.ts` (единый документ §2.5), значение в CSS — `canonical-css.ts`, токен класса — `tailwind-css.ts` / `styled-css.ts`, разметка — `react-html.ts`. Тот же вызов кодека возвращает **отношения куска** — что этот кусок делает с другими: `PromoBox` `import`-ит `Badge`, `call`-ит его в разметке (подвид `framework`), `Section` `call`-ит `styled.section` (подвид `styles`) и `assign`-ит литерал свойству `padding`. Канонизация — две ступени: эквивалентность даёт **один узел** (`c ? a : b` и `if (c) x = a; else x = b;`; `styled.section` и `<section>`; `p-[14px]` и `padding: 14px`), близость — **разные узлы одного семейства** (`switch` и цепочка `if`; `div` / `main` / `section`). Каждый узел формы несёт `origin` — обратную ссылку на узел оригинала.
3. **Слой 3 — проекция FA.** Тап FA берёт из **готовой** формы то, о чём спрашивают YAML-правила, и добавляет слой 1 целиком — потому что FA судит оригинал: `kind` (`own`, `parent`, `ancestors`, `descendants`, `chain`) и `location`. В записи FA слой 1 и результат кодека стоят **в одном поле**: у литерала `text: 18px` — как написано (слой 1), а `kind: dimension` — вид, который знает css-tree (слой 2); у токена `raw: "p-[14px]"` — как написано, `known: true` — словарь Tailwind (слой 2). Точного числа (`canonicalNumeric`) и узла дерева в записи FA нет — это проекции CU. Правилу FA нужен текст для сообщения и вид для запроса, а не число. **Отношения тап в запись не кладёт** — они уходят в общую таблицу `edges` через IndexRunner (стадия 2, §2.5).

**Что в записи FA из какого слоя — для четырёх записей этого разбора:

| Запись | Слой 1 — как написано | Слой 2 — нормальная форма | CU | FA |
| :--- | :--- | :--- | :--- | :--- |
| `Section` (201) | `tag: styled.section`, `pieces: text 18px` | `CanonicalCssDecl { prop: padding, canonicalNumeric: 18, sourceDialect: styled-components }` | `cu:styles:prop:padding`, точное `18px` — матчер `css_numeric` | `literals[].kind = dimension`, `text = 18px` — ветка (d) |
| `PromoPanel` (202) | `raw: "p-[14px]"`, `known: true` | `CanonicalCssDecl { prop: padding, canonicalNumeric: 14, sourceDialect: tailwind, sourceToken: p-[14px] }` | тот же ключ `cu:styles:prop:padding`, точное `14px` | `classes.any.known = true` — `no-tailwind` |
| `PromoBox` (201) | `jsx[].tag = Section`, `attributes[].name = onMouseEnter` | узел `section` с атрибутом `onMouseEnter` | `cu:dom:tag:section`; behavior: `event_handler` | `jsx[]` как написано, `framework.handler` |
| синоним тега | `jsx[].tag = b` / `strong` | **эквивалентность — кодек** `react-html.ts`: нативный `b` читается как узел `strong` (и `i` как `em`) — один узел | `dom_tag` match, evidence 1.0 | слой 1 хранит тег **как написано**: `b` и `strong` — два разных имени, YAML их различает |
| контейнер | `jsx[].tag = article` / `div` | **близость — таблица** `utils/normalize/markup/tag-closeness.ts`: два разных узла, 0.7; `h2` ↔ `div` — 0.2 | `article~div` — match, evidence 0.7; `h2~div` — 0.2 | `article` и `div` — два разных имени; таблицу близости FA **не читает** (evidence в FA нет) |

Одна декларация `padding` — две проекции одной формы: CU берёт точное число и сравнивает `14 / 18`, FA — вид значения и текст для сообщения. Форма посчитана один раз; ни одно значение не считалось дважды. UU эти записи не читает: он сравнивает тела функций, а `PromoBox` и `PromoPanel` тела не считают — только возвращают разметку. EU читает у них только вид узла (`ArrowFunction`, 219) — сущности здесь нет.

**JSDoc и `kind` — оригинал.** Правила `jsdoc-required`, баррел, `no-props-drilling` спрашивают вид узла **как написано**; JSDoc читается существующей функцией `docsOf` (`tree.ts:488` — для стрелки документ лежит на `VariableStatement`). Полный разбор функции через обе записи — `uu-workflow.md`, второй проход.

##### Откуда берутся имена видов и как их спрашивает YAML

`architecture.yaml` называет виды узлов по имени — `FunctionDeclaration, ArrowFunction, FunctionExpression, ClassDeclaration, VariableDeclaration`. Это **не наши имена и не наш список**: это словарь парсера, `ts.SyntaxKind` у ts-morph. У архитектуры нет и не может быть своей таблицы «вид → слово»: парсер отдаёт имя строкой, запись хранит её один в один. Где что лежит — единый документ §1.2, «Словари и нормализаторы».

| Шаг | Кто | Что происходит | На примере 201 |
| :--- | :--- | :--- | :--- |
| 1. Словарь | ts-morph | у каждого узла уже есть имя вида и числовой код | `PromoBox` — `ArrowFunction`, код 219 |
| 2. Слой 1 | `kindFact()` (`normalize/tap.ts`) | имя узла пишется в запись строкой: `kind.own.is`, `parent.is`, `ancestors[].is`, `descendants[].is`; код — в `records.kind_code` | `"own": { "is": "ArrowFunction" }`, `"parent": { "is": "VariableDeclaration" }` |
| 3. Поток 2 | компилятор YAML | на **каждое** имя из запроса — свой ключ: `fa:infer:kind.<путь>.is=<имя>`; `in` — объединение масок ключей, `none` — `NOT` над ним | `fa:infer:kind.descendants.any.is=FunctionDeclaration`, `…=ArrowFunction`, `…=FunctionExpression`, `…=ClassDeclaration`, `…=VariableDeclaration` |
| 4. Вопрос | `matches()` | то же чтение, что у `where` и `infer`: сравнить `is` записи с именем **строго** | 201: `descendants.any.is = ArrowFunction` — нет; `VariableDeclaration` — да |

**Запрос баррела целиком, из `architecture.yaml`:**

```yaml
- kind:
    descendants:
      none: { is: { in: [FunctionDeclaration, ArrowFunction, FunctionExpression, ClassDeclaration, VariableDeclaration] } }
```

Читается так: «ни один потомок файла не имеет вид из списка». Компилятор (единый документ §4.2) делает пять ключей — по одному на имя списка, — и `in` становится объединением их масок; `none` — это `NOT` над объединением. На четырёх записях:

```text
порядок записей: 201 PromoBox · 202 PromoPanel · 203 PromoTag · 204 promoTheme

маска …descendants.any.is=FunctionDeclaration  =  [0, 0, 0, 0]   ни в одном файле нет `function …`
маска …descendants.any.is=ArrowFunction         =  [1, 1, 1, 0]   201, 202, 203 — компоненты-стрелки
маска …descendants.any.is=FunctionExpression    =  [0, 0, 0, 0]
маска …descendants.any.is=ClassDeclaration      =  [0, 0, 0, 0]
маска …descendants.any.is=VariableDeclaration   =  [1, 1, 1, 1]   `const Section`, `export const PromoPanel`, `const fontSize`, `export const promoTheme`
                                                        OR
«есть хоть один из списка»                      =  [1, 1, 1, 1]
                                                       NOT
«ни одного» — условие баррела                   =  [0, 0, 0, 0]
```

Ни один из четырёх файлов — не баррел, и это верный ответ: каждый что-то объявляет. Баррел — файл, где из списка нет ничего; здесь таких нет.

**Что здесь не захардожено.** Ни одного имени в коде: список живёт в YAML, имена — в словаре парсера, ключи собирает компилятор. Добавить в список `InterfaceDeclaration` — одна строка в YAML; при следующем прогоне появится ключ `fa:infer:kind.descendants.any.is=InterfaceDeclaration`, а код не изменится.

**Что одинаково, а что нет — по правилу двух ступеней** (единый документ §2.5). **E — эквивалентность**: одно и то же → один узел, evidence 1.0. **C — близость**: похожее, но не то же → два узла, evidence из таблицы близости. **N — не то**: evidence 0. Формат таблицы тот же, что в едином документе: запись A, запись B, ступень, во что превращается каждая, evidence.

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| F1 | `c ? a : b` в присваивании | `if (c) x = a; else x = b;` | **E** | `SELECT` | `SELECT` | 1.0 |
| F2 | `return c ? a : b;` | `if (c) { return a; } else { return b; }` | **E** | `RETURN` ×2 (выходы) + `SELECT` ×1 | `RETURN` ×2 + `SELECT` ×1 | 1.0 |
| F3 | `function f() {…}` | `const f = () => {…}` (без `this` / `arguments`) | **E** | функция | функция | 1.0 |
| F4 | `<b>x</b>` | `<strong>x</strong>` | **E** | `strong` | `strong` | 1.0 |
| F5 | цепочка `if / else if` | `switch (x) {…}` | **C** | `BRANCH{if}` | `BRANCH{switch}` | **0.8** |
| F6 | `<article>` | `<div>` | **C** | `article` | `div` | **0.7** |
| F7 | `<h2>` | `<div>` | **C** | `h2` | `div` | **0.2** |
| F8 | `<section>` | `<div>` | **N** | `section` | `div` | **0** |

**Два вопроса — два слоя.** «Сколько выходов у функции?» — поведение, отвечает нормальная форма (слой 2): у F2 обе записи дают 2 выхода и один узел, и ни один продукт разницы не видит. «Сколько слов `return` написано?» — запись, отвечает слой 1: у A одно слово, у B три. Правило YAML спрашивает запись — и ответ получает из **слоя 1**, а не из нормальной формы. На `calcScore` из `duplicates.md` (полный разбор — единый документ, «Пример 5 (FA)»):

| Правило YAML | Откуда ответ | A | B |
| :--- | :--- | :--- | :--- |
| `returnExits > 3` — «сколько выходов у функции» | слой 2: нормальная форма | **3** | **3** |
| `returns.count > 1` — «не больше одного слова `return`» | слой 1: узлы `ReturnStatement` оригинала | **1** — не находит | **3** — находит |
| `select.count` — «сколько выборов значения написано» | слой 1: `ConditionalExpression` + `IfStatement` + `SwitchStatement` оригинала | **10** (`ternary` 7, `if` 3, `switch` 0) | **8** (`ternary` 0, `if` 7, `switch` 1) |
| `branchCount` — «сколько ветвлений осталось в форме» | слой 2: `ir.branches` — то, что не свёрнуто в `SELECT` | **0** (все три `if` — с присваиванием) | **0** (`switch` — выбор значения → `SELECT`, K13; пять `if` с присваиванием и хвост `if / else` с `return` свёрнуты) |

Поведение одно — правило `returnExits` их не различает, правило `returns` различает: второе спрашивает запись. Слой 1 и слой 2 не смешиваются: если счёт `return` взять из нормальной формы, правило ответит неверно; если из-за правила разворачивать нормальную форму, она перестанет быть одной для всех. Для сравнения пар (UU) тернарник и `if`-цепочка с `return` — один узел: там спрашивают о поведении.


#### 1.1. Что из исходника куда попадает

| Строка исходника (201) | Слой 1 — кто читает | Словарь или кодек | Поле записи FA | Значение | Отношение → цель (общая `edges`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `import styled from "styled-components"` | TS | словарь: `ts.SyntaxKind` (`ImportDeclaration`) | `imports[]` | `{ form: import, source: styled-components }` | `import` → `node_modules/styled-components` |
| `import { Badge } from "@md-code/components/atoms/Badge"` | TS + `PathCanonicalizer` | словарь: `ts.SyntaxKind`; путь — `aliases` | `imports[]`, `framework.links[]` | алиас `@md-code/components` → `packages/components/atoms/Badge/index.tsx` | `import` → `packages/components/atoms/Badge/index.tsx` |
| `const Section = styled.section\`…\`` | TS + ридер стилей | вид узла — словарь: `VariableDeclaration` (260); текст шаблона — кодек `styled-css.ts` → CSS-декларации | кусок `Section` → `framework.css.templates[]` | `tag: styled.section`, 3 декларации | `call`, подвид `styles` → `styled.section` |
| `padding: 18px` | разбор значения | кодек `canonical-css.ts` → `CanonicalCssDecl { prop: padding, kind: dimension, canonicalNumeric: 18 }`; имена `padding` и `dimension` — словарь css-tree | `declarations[].literals[]` | `{ kind: dimension, text: 18px, prop: padding }` | `assign` → `padding` |
| `box-shadow: 0 1px 3px #00000020` | разбор значения | кодек `canonical-css.ts` — по одному `CanonicalCssDecl` на значение | `declarations[].literals[]` | четыре литерала: `0`, `1px`, `3px`, `#00000020` | `assign` → `box-shadow` |
| `export const PromoBox = () => (…)` | TS + ридер компонентов | вид узла — словарь: `ArrowFunction` (219); тело — кодек `ts-canonical-ir.ts` → `CanonicalFunctionIR` | `exports[]`, кусок `PromoBox` → `framework.component` | `true` | — (`export` в словаре — для реэкспорта `export … from`) |
| `<Section onMouseEnter={open}>` | ридер JSX | кодек `react-html.ts` → `CanonicalHtmlTree` (узел `section`, атрибут `onMouseEnter`); тег — словарь HTML | `framework.jsx[]` | `{ tag: Section, attributes: [{ name: onMouseEnter, value: {open} }] }` | `call`, подвид `framework` → `Section`; `read` → `open` |
| `<Badge tone="muted" count={2} />` | ридер JSX + импорты файла | кодек `react-html.ts`; ссылка — `aliases` | `framework.jsx[]`, `framework.links[]` | `{ name: Badge, module: packages/components/atoms/Badge/index.tsx }` | `call`, подвид `framework` → `Badge`; `assign` → `tone` |
| `onClick={toggle}` | ридер JSX | кодек `react-html.ts` — атрибут события | кусок `toggle` → `framework.handler` | `true` | `read` → `toggle` |

То же для 202: ридер class-атрибута читает `className`, словарь Tailwind узнаёт каждый токен (`raw`, `known`), кодек `tailwind-css.ts` приводит его к CSS-декларации — а в запись FA токен попадает **как написано**: `framework.tailwind.classes[]`.

#### 1.2. Единый тип записи — `EmittedRecord`

Сказано в едином документе, §1.4 (`packages/eslint-plugin/rule/types.ts`): **один тип для всех четырёх продуктов**. Тап каждого продукта — `NormalizerTap` — возвращает из одного прохода массив таких записей:

```typescript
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
```

Сам тип — дословно из документа:

```typescript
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
```

**Тип один. Разное — только то, что тап положил в `stream1Form`.** Остальные поля одинаковые у всех продуктов:

| Поле | Что это | Куда попадает | Кэш / слой |
| :--- | :--- | :--- | :--- |
| `localKey` | имя куска внутри файла | `records` (`UNIQUE(namespace_id, file_id, local_key)`) | — |
| `parentLocalKey` | кусок, внутри которого лежит этот; `null` — корень файла | `records.parent_record_id` | — |
| `kindCode` | вид куска | `records.kind_code` | — |
| `name`, `lineStart`, `lineEnd`, `sizeMetric` | имя, строки, размер | `records` | — |
| `formHash` | хеш формы: совпал — пересчитывать нечего | `records.form_hash` | — |
| **`stream1Form`** | **Поток 1** — тело записи. Единственное поле, где продукты отличаются | `record_blobs.form_blob` | кэш `index.sqlite`, слой **L1** |
| **`stream2Postings`** | **Поток 2** — ключи и их кратность | `postings` → `PostingCSR` | кэш `index.csr.bin`, слой **L2** |

**Отношений куска в записи нет.** Они общие (`import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`; §2.5): их считает кодек уровня 1 один раз на файл вместе с нормальной формой, и пишет их IndexRunner в `edges` без `namespace_id` — мимо тапов. Тап FA их не видит и не возвращает; в `EmittedRecord` поля для них нет.

#### 1.3. Записи 201 и 202 — `EmittedRecord` тапа FA

Тот же тип, дословно из документа (§1.4): `localKey` … `formHash`, затем два поля продукта — `stream1Form` и `stream2Postings` (отношений в записи нет: они общие, в `edges`). Кодек один раз прошёл `PromoBox.tsx`, и тап FA спроецировал из готовой нормальной формы массив записей — по одной на кусок файла. Показана запись куска `PromoBox` (стиль-блоки `Section`, `Title`, `Row`, `Label`, `TrackButton` — отдельные записи того же типа):

```json
{
  "localKey": "PromoBox",
  "parentLocalKey": null,
  "kindCode": 219,
  "name": "PromoBox",
  "lineStart": 31,
  "lineEnd": 42,
  "sizeMetric": 12,
  "formHash": "0x…",
  "stream1Form": {
    "kind": {
      "own": { "is": "ArrowFunction", "name": "PromoBox", "line": 31 },
      "parent": { "is": "VariableDeclaration", "name": "PromoBox" },
      "ancestors": [ { "is": "VariableDeclaration" }, { "is": "SourceFile" } ],
      "descendants": [ { "is": "JsxExpression", "line": 32, "depth": 3 } ],
      "chain": [ { "name": "PromoBox" }, { "name": "Badge" } ]
    },
    "location": { "fileName": "PromoBox", "node": "components-molecule", "words": ["Promo", "Box"] },
    "imports": [
      { "form": "import", "source": "styled-components" },
      { "form": "import", "source": "@md-code/components/atoms/Badge",
        "named": ["Badge"], "imported": ["Badge"],
        "resolved": "packages/components/atoms/Badge/index.tsx" }
    ],
    "exports": [{ "name": "PromoBox", "from": null, "typeOnly": false }],
    "framework": {
      "component": true,
      "props": [], "forwarded": [],
      "links": [{ "name": "Badge", "module": "packages/components/atoms/Badge/index.tsx" }],
      "jsx": [
        { "tag": "Section",      "attributes": [{ "name": "onMouseEnter", "value": "{open}" }] },
        { "tag": "Title",        "attributes": [] },
        { "tag": "Row",          "attributes": [] },
        { "tag": "Badge",        "attributes": [{ "name": "tone", "value": "\"muted\"" }, { "name": "count", "value": "{2}" }] },
        { "tag": "Label",        "attributes": [] },
        { "tag": "TrackButton",  "attributes": [{ "name": "type", "value": "\"button\"" }, { "name": "aria-pressed", "value": "{active}" }, { "name": "onClick", "value": "{toggle}" }] }
      ]
    }
  },
  "stream2Postings": [
    { "keyString": "fa:infer:framework.css.templates.length>0",                                        "keyHash": "0x…", "count": 5 },
    { "keyString": "fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=dimension", "keyHash": "0x…", "count": 7 },
    { "keyString": "fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=hash",      "keyHash": "0x…", "count": 3 },
    { "keyString": "fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=number",    "keyHash": "0x…", "count": 2 },
    { "keyString": "fa:infer:framework.css.templates.any.comment=null",                                 "keyHash": "0x…", "count": 5 }
  ]
}
```

**По полям — что откуда:**

| Поле | Откуда берётся | Куда попадает |
| :--- | :--- | :--- |
| `kindCode` | числовой код вида узла из словаря `ts.SyntaxKind`: `ArrowFunction` = 219, `VariableDeclaration` = 260; то же, что `kind.own.is`, только числом. Код — не наш: у каждого вида узла он уже есть у парсера | `records.kind_code` |
| `kind` | уже посчитано тапом FA (`normalize/tap.ts`, `kindFact()`) — **слой 1, как написано**; каждое `is` — имя вида узла строкой, взятое у парсера (`getKindName()`), один в один, без перевода; `chain` — тем же тапом: `PromoBox → Badge` через импорт | `stream1Form` → `record_blobs` |
| `location`, `imports`, `exports` | TS-ридер; `resolved` — через `aliases` и `utils/fs` | `stream1Form` |
| `framework.*` | ридер компонентов — **одно пространство** для всех не-TS ридеров | `stream1Form` |
| `stream2Postings` | ключи `fa:infer:*`, собранные компилятором из YAML; `keyHash = blake2b64(keyString)` — вычисляется, в тексте не приводится | `postings` → `PostingCsrView` |

`localKey`…`formHash` — общие поля типа `EmittedRecord`. Отличается только `stream1Form`: FA положил туда то, что файл **написал** (`framework.*`), а ключи (`stream2Postings`) — продуктовые, их эмитит тап FA. Отношений в печати записи нет: они **общие** — их посчитал кодек уровня 1 один раз на файл (`PromoBox → Badge` — `call`, подвид `framework`) и они ушли в `edges` без `namespace_id` (стадия 2, §2.5). FA читает их из общего `EdgeCsrView`, а в свою запись не кладёт.

Записи стиль-блоков — тот же тип; в `stream1Form` у них `framework.css.templates[]`:

```json
{
  "localKey": "Section",
  "parentLocalKey": null,
  "kindCode": 260,
  "name": "Section",
  "lineStart": 4,
  "lineEnd": 8,
  "sizeMetric": 5,
  "formHash": "0x…",
  "stream1Form": {
    "kind": { "own": { "is": "VariableDeclaration", "name": "Section", "line": 4 } },
    "framework": { "css": { "templates": [{
      "tag": "styled.section", "comment": null,
      "declarations": [
        { "prop": "padding",       "pieces": [{ "kind": "text", "text": "18px" }],
          "literals": [{ "kind": "dimension", "text": "18px",    "prop": "padding" }] },
        { "prop": "background",    "pieces": [{ "kind": "text", "text": "#f0f0f0" }],
          "literals": [{ "kind": "hash",      "text": "#f0f0f0", "prop": "background" }] },
        { "prop": "border-radius", "pieces": [{ "kind": "text", "text": "8px" }],
          "literals": [{ "kind": "dimension", "text": "8px",     "prop": "border-radius" }] }
      ]
    }] } }
  },
  "stream2Postings": [
    { "keyString": "fa:infer:framework.css.templates.length>0",                                        "keyHash": "0x…", "count": 1 },
    { "keyString": "fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=dimension", "keyHash": "0x…", "count": 2 },
    { "keyString": "fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=hash",      "keyHash": "0x…", "count": 1 },
    { "keyString": "fa:infer:framework.css.templates.any.comment=null",                                 "keyHash": "0x…", "count": 1 }
  ]
}
```

`display: flex` и `cursor: pointer` литералов не дают: `flex` и `pointer` — ключевые слова CSS, а не значения, которые автор придумал.

#### 1.4. Специфика продукта: почему значение разложено на `pieces[]` и `literals[]`

У записи могло быть одно поле `value` с готовым текстом. Оно не отвечает ни на один вопрос правил:

| Вопрос правила | Что нужно в записи | Поле |
| :--- | :--- | :--- |
| Вписал ли автор значение сам? | каждое число, цвет, процент **из текста** — по отдельности | `literals[]` |
| Или это чтение имени / пути темы? | границы `${…}` и текст внутри них | `pieces[]` |
| Есть ли арифметика над путём темы (ветка e)? | текст выражения целиком, чтобы применить `matches: "* * *"` | `pieces[].text` |

Правило читает ровно эти пути. `literals.any.kind`, `text`, `prop` — это ветка (d) `proper-values`; `pieces.where.filter.kind = expr` и `text matches "*theme.*"` — ветка (e). Поэтому значение режется на **куски** по границам `${…}` и `#{$…}`:

- `text` — то, что автор написал в CSS-тексте;
- `expr` — то, что стоит в интерполяции, с его текстом как написано.

А `literals[]` — это **выжимка из кусков вида `text`**: каждое число, цвет или процент, вписанный в текст, попадает сюда отдельной строкой — и только они. `11` внутри `calc(… * 11)` автор вписал, значит это литерал, и ветка (d) его находит.

#### 1.4.1. Запись 202 — что осталось от Tailwind

```json
{
  "localKey": "PromoPanel",
  "parentLocalKey": null,
  "kindCode": 219,
  "name": "PromoPanel",
  "lineStart": 3,
  "lineEnd": 14,
  "sizeMetric": 12,
  "formHash": "0x…",
  "stream1Form": {
    "kind": {
      "own": { "is": "ArrowFunction", "name": "PromoPanel", "line": 3 },
      "parent": { "is": "VariableDeclaration", "name": "PromoPanel" },
      "ancestors": [ { "is": "VariableDeclaration" }, { "is": "SourceFile" } ],
      "chain": [ { "name": "PromoPanel" }, { "name": "Badge" } ]
    },
    "location": { "fileName": "PromoPanel", "node": "components-molecule", "words": ["Promo", "Panel"] },
    "imports": [
      { "form": "import", "source": "@md-code/components/atoms/Badge",
        "named": ["Badge"], "imported": ["Badge"],
        "resolved": "packages/components/atoms/Badge/index.tsx" }
    ],
    "exports": [{ "name": "PromoPanel", "from": null, "typeOnly": false }],
    "framework": {
      "component": true, "props": [], "forwarded": [],
      "links": [{ "name": "Badge", "module": "packages/components/atoms/Badge/index.tsx" }],
      "jsx": [
        { "tag": "section", "attributes": [{ "name": "className", "value": "\"p-[14px] bg-[#fafafa] rounded-[5px]\"" }, { "name": "onMouseEnter", "value": "{open}" }] },
        { "tag": "h2",      "attributes": [{ "name": "className", "value": "\"text-[19px] text-[#0d0d0d] tracking-[0.6px]\"" }] },
        { "tag": "div",     "attributes": [{ "name": "className", "value": "\"flex gap-[10px] shadow-[0_1px_2px_#00000018]\"" }] },
        { "tag": "Badge",   "attributes": [{ "name": "tone", "value": "\"muted\"" }, { "name": "count", "value": "{2}" }] },
        { "tag": "span",    "attributes": [{ "name": "className", "value": "\"cursor-pointer opacity-95\"" }] },
        { "tag": "button",  "attributes": [{ "name": "onClick", "value": "{toggle}" }, { "name": "className", "value": "\"cursor-pointer\"" }] }
      ],
      "tailwind": { "classes": [
        { "raw": "p-[14px]",     "known": true }, { "raw": "bg-[#fafafa]",            "known": true },
        { "raw": "rounded-[5px]", "known": true }, { "raw": "text-[19px]",            "known": true },
        { "raw": "text-[#0d0d0d]","known": true }, { "raw": "tracking-[0.6px]",       "known": true },
        { "raw": "flex",         "known": true }, { "raw": "gap-[10px]",              "known": true },
        { "raw": "shadow-[0_1px_2px_#00000018]", "known": true }, { "raw": "cursor-pointer", "known": true },
        { "raw": "opacity-95",   "known": true }
      ] }
    }
  },
  "stream2Postings": [
    { "keyString": "fa:infer:framework.tailwind.classes.any.known=true", "keyHash": "0x…", "count": 12 }
  ]
}
```

У 202 нет `framework.css` и нет ни одного литерала: двенадцать токенов (одиннадцать уникальных — `cursor-pointer` написан дважды) остались токенами **как написано**. В индекс ушёл один ключ — `fa:infer:framework.tailwind.classes.any.known=true`, count 12: именно его читает правило `no-tailwind`.

#### 1.4.2. Три прочтения одного значения

Одно и то же поле `value` в CSS бывает тремя разными вещами. Запись FA их различает, и поэтому разные ветки правила судят разные вещи.

| Что написано (203) | `pieces[]` | `literals[]` | Кто судит | Почему |
| :--- | :--- | :--- | :--- | :--- |
| `font-size: 16px` | `text: 16px` | `{ kind: dimension, text: 16px }` | ветка (d) | автор вписал значение |
| `font-size: ${fontSize}` | `expr: fontSize` | пусто | ветки (a)(b)(c) через `resolution` | чтение **имени**: значение принадлежит константе, не этой строке |
| `font-size: $font-size-scss` | `text: $font-size-scss` | пусто | ветки (a)(b)(c) через `resolution` | то же чтение имени, в диалекте SCSS |
| `padding: calc(${theme.offsets.elementContent} * 11)` | `text: calc(`, `expr: theme.offsets.elementContent`, `text: * 11)` | `{ kind: number, text: 11 }` | ветки (a)(b), и (e) | чтение **пути темы**, изменённое вне темы |
| `gap: ${({ theme }) => theme.offsets.tagGap}` | `expr: theme.offsets.tagGap` | пусто | ветка (b) | путь темы, которого у провайдера нет |
| `box-shadow: 0 1px 3px #00000020` (201) | `text` | четыре литерала | ветка (d): `0` и `1px` отсекает `text notIn`, `3px` и `#00000020` — match по ветке (d) | литералы считаются по одному |
| `className="p-[14px]"` (202) | — | пусто | `no-tailwind` по `classes.any.known` | токен класса остаётся токеном |

#### 1.5. Где лежит результат стадии

Нормальная форма жила только внутри `tap.extract` — в базу она не пишется. Пишется её проекция для FA: кодируется `msgpackr`, сжимается `zstd` (уровень 1), уходит строкой в `record_blobs` под пространством имён `fa`. «Без текста» значит: без узлов AST и без тела файла. Строки, которые читает правило — имена, токены, значения, текст выражения — остаются.

**Как запись читается обратно.** Поток 2 (`index.csr.bin`) при открытии сессии читается **целиком одним куском**: один `ArrayBuffer`, TypedArray поверх него, без копирования и без распаковки — там уже числа. Поток 1 в память не грузится: запись читается **по одной**, и только когда её назвала маска. `readBlob(recordId)` — функция, которую плагин отдаёт продукту в `SagaStreamContext` — достаёт строку `record_blobs`, распаковывает `zstd`, декодирует `msgpackr` и возвращает объект. Так, а не иначе, потому что индекс маленький и нужен весь (собрать маску — пройти срез ключа подряд), а запись большая и нужна немногим. Отдельного «кэша записей в памяти» нет.

Физически: одна строка `record_blobs` — `record_id`, `form_hash`, `form_blob`. `form_hash` — хеш записи; если файл изменился, но запись нет (правка в комментарии), `form_hash` совпадает, и пересчитывать дальше нечего.

В том же проходе из **той же** нормальной формы тот же кусок файла проецируют тапы CU, UU и EU — каждый берёт своё и пишет под своим `namespace_id`: CU — дерево тегов и канонические декларации, UU — мультимножества, EU — форму сущности. Для `Section` это значит: дерево и `canonicalNumeric = 18` — у CU, `literals[].kind = dimension` и `text = 18px` — у FA, из одного `CanonicalCssDecl`. Один парсинг, одна форма, четыре проекции. Разбор CU — в `Normalizing_dom.md` и `InvertedCSR.md`.

Таблица `record_blobs` общая, но строки разных namespace не пересекаются: каждая запись объявлена в таблице `records` со своим `namespace_id` (схема §2.1: `UNIQUE(namespace_id, file_id, local_key)`), а `record_blobs` ссылается на неё по `record_id`.

---

### Стадия 2. index — инвертированный индекс и связи (Поток 2)

**Кэш.** Читает: `index.csr.bin` (слой L2) — `PostingCSR` и `EdgeCSR` одним куском в память. Пишет: продуктовые ключи в `postings` (их эмитит тап) и **общие отношения** в `edges` (их посчитал кодек уровня 1 один раз на файл, без `namespace_id`, и пишет их IndexRunner — мимо тапов), затем плагин пересобирает из них `index.csr.bin`. Читает `files`/`layer_versions` — не этот шаг, а `planNamespaceInvalidation` (раздел «Тёплый прогон»).

У FA есть тот же инвертированный индекс, что у CU, UU и EU, — **`PostingCSR`**. Это и есть «Поток 2». Разница между продуктами только в том, откуда берутся ключи: у CU/EU/UU список ключей задан в коде продукта, у FA он **собран из `architecture.yaml`** на старте. Один индекс, одно хранилище; своего FA не держит.

**Где лежит.** `PostingCSR` — это TypedArray в памяти: `keyHashes`, `offsets`, `recordIds`, `counts` (+ `dfRanks`, `stopFlags`). При старте тёплого прогона он читается одним куском из файла `index.csr.bin` в `node_modules/.cache/md-code/` (§2.1), без построчной вычитки из SQLite. В SQLite то же лежит построчно в таблицах `posting_dict` (ключи) и `postings` (ключ → запись). `index.csr.bin` — снимок этих таблиц; при расхождении `csr_generation_hash` снимок пересобирается из SQLite.

**Что в нём нет.** Никаких строк и значений: ни `18px`, ни `#f0f0f0`, ни текста выражения. Только 64-битный хеш ключа и номера записей. Значения — в Потоке 1 (`record_blobs`, стадия 1).

#### 2.1. Откуда берутся ключи

**Кто делает:** `yaml-compiler.ts` (`packages/follow-architecture/config/`) — на старте, до чтения каких-либо файлов. **Где лежит результат:** только в памяти, на время прогона — это часть `CompiledFaPlan`; в базу не пишется. Изменится YAML — план соберётся заново.

Компилятор обходит `infer` каждого правила и расщепляет каждый предикат (**Index Pushdown**, §4.1):

| Что стоит в YAML | Что с этим делает компилятор | Куда попадает |
| :--- | :--- | :--- |
| `kind: { in: [dimension, hash, number, percentage] }` | `in` — перечисление: один ключ на каждое значение | **Поток 2**: `…literals.any.kind=dimension`, `…=hash`, `…=number`, `…=percentage` |
| `kind: { descendants: { none: { is: { in: [FunctionDeclaration, ArrowFunction, FunctionExpression, ClassDeclaration, VariableDeclaration] } } } }` — вид узла | то же: `in` — по ключу на **каждое имя вида**, `any` / `none` — маска или `NOT` над ней. Имена — не наши: это словарь `ts.SyntaxKind`, компилятор берёт их из YAML как строки | **Поток 2**: `…kind.descendants.any.is=FunctionDeclaration`, `…=ArrowFunction`, `…=FunctionExpression`, `…=ClassDeclaration`, `…=VariableDeclaration` |
| `length: { gt: 0 }` | «непустой список» — самостоятельный ключ | **Поток 2**: `…templates.length>0` |
| `comment: { isNull: true }` | одно значение | **Поток 2**: `…templates.any.comment=null` |
| `text: { notIn: ["0", "1px", …] }`, `prop: { notIn: […] }`, `matches` | **не индексируются**: для них нужны сами строки | **только память** — остаточная проверка (Residual Closure), исполняется по Потоку 1 в стадии 4 |
| `entity`, `resolution`, `references` | зависят от других файлов | **только память** — вычисляются в `runSaga` (стадия 3) |

Ключ — строка `fa:infer:<путь в записи>=<значение>`; движок хеширует её `blake2b64`, и в `PostingCSR` лежит только число. Здесь ключи показаны строками.

#### 2.2. Что эмитит проход

В индекс попадают только те ключи, на которые файл отвечает **без других файлов**. Всё, что требует другого файла, — в стадии 3.

| Строка-ключ | 201 | 202 | 203 |
| :--- | :--- | :--- | :--- |
| `fa:infer:framework.css.templates.length>0` | 5 | — | 1 |
| `fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=dimension` | 7 | — | — |
| `fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=hash` | 3 | — | — |
| `fa:infer:framework.css.templates.any.declarations.any.literals.any.kind=number` | 2 | — | 1 |
| `fa:infer:framework.tailwind.classes.any.known=true` | — | 12 | — |
| `fa:infer:framework.css.templates.any.declarations.any.pieces.where.kind=expr` | — | — | 3 |
| `fa:infer:framework.css.templates.any.comment=null` | 5 | — | — |

#### 2.3. Картинка индекса

```javascript
// PostingCSR в RAM: три плоских TypedArray, порядок строк — как в таблице выше
offsets   = [0, 2, 3, 4, 6, 7, 8, 9]        // 7 ключей → 8 границ
recordIds = [201, 203,  201,  201,  201, 203,  202,  203,  201]
counts    = [  5,   1,    7,    3,    2,   1,   12,    3,    5]
```

Ключ `kind=number` лежит между границами `offsets[3] = 4` и `offsets[4] = 6`: записи `201` (два раза — `0` и `0.85`) и `203` (один раз — `11`). Длина `offsets` всегда на единицу больше числа ключей: последняя граница закрывает последний список.

#### 2.4. Поиск по индексу — BitSet

**BitSet — это что.** Один плотный массив битов: по одному биту на каждую запись всего репозитория. Бит = 1 — «эта запись отвечает ключу», 0 — «не отвечает». Это не хранилище, а **временная маска отбора**: она живёт в памяти, пока исполняется одно правило, и никуда не пишется.

**Где лежит.** Только в памяти, на время `runSaga`. Построил — пересёк — выбросил.

**Кто строит.** `runSaga` FA. Берёт ключ, находит его срез в `PostingCSR` (`offsets[i] … offsets[i+1]`), читает оттуда `recordIds` и ставит биты. Один ключ — одна маска.

**Зачем.** Чтобы не читать Поток 1 для всех записей. Маска говорит, **какие** записи читать; читает их потом остаточная проверка (стадия 4).

Чтобы отобрать записи для ветки (d), нужны те, у которых есть хотя бы один ключ из четырёх `kind=…`. Четыре маски складываются через `OR`:

```text
kind=dimension  →  [1,0,0,0,0,…]   (запись 201)
kind=hash       →  [1,0,0,0,0,…]   (запись 201)
kind=number     →  [1,0,1,0,…]   (записи 201, 203; порядок записей 201, 202, 203, 204)
kind=percentage →  [0,0,0,0,0,…]
                     OR
маска (d)       =  [1,0,1,0,…]   → читать Поток 1 только для 201 и 203
```

Тот же приём для гейтов: `where: entity ∈ {atom, molecule, section}` даёт свою маску, `ignore` — свою; итог: `маска(d) AND маска(where) AND NOT маска(ignore)`. Запись 202 под (d) не попадает — ни одного ключа `literals.any.kind=…`, бита нет.

По документу (§2.2) весь BitSet на 210 000 записей — около 26 КБ, целиком в кэше процессора; пересечение масок — микросекунды.

#### 2.5. Связи — `EdgeCSR`

**Где лежит.** Рядом с `PostingCSR`, в том же `index.csr.bin`; в SQLite — таблица `edges`. Это **Поток 2**: направленный граф отношений между кусками, по ребру на каждое отношение куска к другому куску. Обход в обе стороны — прямой (`fwdOffsets`) и обратный (`revOffsets`).

**Словарь отношений один для всего языка** (единый документ §4.3): `import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`. Своих имён рёбер у FA нет, как ни у одного продукта. Отношения — часть нормальной формы: какой кодек в `@md-code/utils/normalize/` какое отношение считает — таблица в едином документе, §2.6 «Отношения — часть нормальной формы». FA их только читает. Для записи 201:

| Что написано (201) | Отношение | Цель (`target_symbol`) |
| :--- | :--- | :--- |
| `import { Badge } from "@md-code/components/atoms/Badge"` | `import` | `packages/components/atoms/Badge/index.tsx` |
| `<Badge tone="muted" count={2} />` в разметке | `call` | `packages/components/atoms/Badge/index.tsx#Badge` |
| `import styled from "styled-components"` | `import` | `node_modules/styled-components` — пакет, конкретный подмодуль; `dst_file_id` пуст |
| `` styled.section`…` `` (запись `Section`) | `call`, подвид `styles` | `styled.section` — вызов конструктора стилевого блока |
| `padding: 18px` в `styled.section` (запись `Section`) | `assign` | свойству `padding` присваивается литерал — `declare` в CSS только «объявлен блок» |
| `gap: ${({ theme }) => theme.offsets.tagGap}` (203) | `read` | `theme.offsets.tagGap` — путь темы; `flags` несёт путь `scopeAccess` |

```text
src     = 201 (PromoBox)
target  = packages/components/atoms/Badge/index.tsx#Badge
edgeKind = call        ← компонент вызывает компонент; «рендера» как отдельного вида ребра нет
```

Кто читает — все четыре продукта, каждый своё (единый документ §4.3 «Отношения»): L0b (импортёры изменённого файла — по `revOffsets`, отношение `import`), классификация `molecule`/`atom` (`call`-отношение к компоненту другого модуля — стадия 3), CU — тот же `call` для фильтра `same-import`, FA — все отношения по матрице `actions`. Рёбра считает кодек **один раз на кусок** и пишет IndexRunner без `namespace_id`; FA их не строит и не копирует к себе.

**Цель вне файлов проекта.** У отношения цель — не всегда файл репозитория: `Math.pow`, `styled-components`, символ из `node_modules`. Кодек пишет цель как в исходнике; канонизатор путей (единый документ §1.3) превращает её в один из трёх видов: файл проекта — канонический ключ; пакет — `node_modules/<пакет>/<подмодуль>` (именно подмодуль: `lodash/string` и `lodash` — разные цели); глобальный объект — `global#<имя>`. Для последних двух `dst_file_id` пуст, и L0b таких рёбер не читает — файла, чьи импортёры искать, нет.

---

### Стадия 3. filter — что вычисляется из других файлов (гейты)

Стадия `filter` в FA — это исполнение `where` и `entities[].infer` тем же `matches()`, что и правила: гейты `ignore` / `where` / `when` — запросы того же языка (единый документ §4.0).

**Кэш.** Читает: Поток 1 (`record_blobs`, слой L1) — запись файла и записи провайдеров; `EdgeCSR` (слой L2) — отношения к другим кускам. Пишет: **ничего** — результат живёт один прогон.

Эти поля **не пишутся с записью и не попадают в индекс**. Их считает `runSaga` FA, когда все записи и связи уже собраны. **Где лежат:** только в памяти, на время одного `runSaga`; после возврата `SagaOutput` они исчезают. Изменится YAML или запись — считаются заново.

Кто передаёт `runSaga` исходные данные: плагин, через `SagaStreamContext` — `postings` (`PostingCSR`), `edges` (`EdgeCSR`), `readBlob`, `changedFileIds`.

#### 3.1. Классификация: какой кусок что такое

**Кто делает:** `runSaga` FA. **Что читает:** Поток 1 (`readBlob`) и `EdgeCSR`. **Что пишет:** никуда — `assigned` и результат живут в памяти.

Сущности спрашиваются по порядку `architecture.yaml`; первый ответ побеждает. **`assigned`** — это BitSet того же вида, что в стадии 2: по биту на кусок; бит = 1 — «кусок уже назван». После каждого вопроса выполненная маска снимается операцией `ANDNOT`, поэтому кусок, названный `section`, уже не станет `molecule`.

| Вопрос по порядку | 201 `PromoBox` | 202 `PromoPanel` | 203 `PromoTag` |
| :--- | :--- | :--- | :--- |
| `testCode` | нет: нет `framework.test`, файл не в тестах | нет | нет |
| `entry` | нет: `exports.length > 0` | нет | нет |
| `themeProvider` | нет: нет `ThemeProvider` в `jsx` и в `imports` | нет | нет |
| `section` | нет: `component: true`, но `location.node = components-molecule` — не дом секции | нет | нет |
| `molecule` | **да**: `component: true` и есть отношение `call` (подвид `framework`) к компоненту другого модуля — в записи это `links.any.module` (`Badge` из другого модуля) | **да** | нет: `links` пуст — `Label` из этого же файла, отношения `call` к чужому компоненту нет |
| `atom` | — | — | **да**: `component: true` и ни одного компонента из другого модуля |

Дальше по порядку для остальных кусков файла: `Section`, `Title`, `Row`, `Label`, `TrackButton` (201) и `Label` (203) — каждый `styleBlock`; `fontSize` (203, `const fontSize = "16px"`) — `constant`: это именованное объявление в файле, и по правилу куска (единый документ §2.6) оно кусок. `toggle`, на который ссылается `onClick`, куском **не является**: в файле 201 он не объявлен, на него только ссылаются (`onClick={toggle}` — отношение `read`). Файл 204: объектный литерал `promoTheme`, члены которого — таблицы токенов, — `theme`.

#### 3.2. `resolution` — только для трёх «чтений»

**Что это:** ответ на вопрос «к чему приходит это значение, если пройти по именам до конца». **Кто делает:** `runSaga` FA. **Что читает:** Поток 1 текущей записи и Поток 1 записей-провайдеров. **Где лежит:** только в памяти — на время работы того правила, которое его попросило.

Правило называет провайдеров: `when: { entity: { theme: … } }`. Для записи 203 это литералы записи 204. Тогда каждая декларация `Label` получает `resolution`:

```json
[
  { "prop": "font-size", "rawValue": "${fontSize}",
    "resolvedValues": [{ "value": "16px", "object": null, "valid": true }], "unresolved": [] },
  { "prop": "padding",   "rawValue": "calc(${theme.offsets.elementContent} * 11)",
    "resolvedValues": [{ "value": "calc(11 * 11)", "object": "promoTheme", "valid": true }], "unresolved": [] },
  { "prop": "gap",       "rawValue": "${theme.offsets.tagGap}",
    "resolvedValues": [], "unresolved": [{ "kind": "absent", "object": "promoTheme" }] }
]
```

Литеральные декларации записи 201 в `resolution` не нуждаются: их значение и есть написанное.

#### 3.3. Что попадает в индекс только теперь

`fa:entity:molecule` → `201`, `202`; `fa:entity:atom` → `203`; `fa:entity:styleBlock` → `201`, `203`; `fa:entity:theme` → `204`. Сущность — вывод, а не то, что пишет воркер: в `PostingCSR` эти ключи добавляются **после** классификации, в `runSaga`.

---

### Стадия 4. matcher — правила

**Кэш.** Читает: `CompiledFaPlan` (только память — ключи и остаточные проверки, собранные `yaml-compiler.ts` из YAML); `PostingCSR` (слой L2) — для масок; Поток 1 (`record_blobs`, слой L1) — только отобранные записи. Пишет: **ничего**. Гейты `ignore`/`where`/`when` входят в хеш слоя L3 — поэтому их правка даёт план `L3_MATCH_AND_POLICY`.

#### 4.1. Гейты

Гейты — это `ignore`, `where`, `when` правила. **Что это:** BitSet-маски (стадия 2, п. 4), по одной на гейт; **где живут:** только в памяти, на время правила. `where` читает сущности, полученные в стадии 3.

`ignore` (тесты) — все три файла проходят. `where` правила `proper-values`: сущность файла ∈ {`atom`, `molecule`, `section`} — `201` и `202` молекулы, `203` атом. Правило запускается.

#### 4.2. Остаточная проверка для ветки (d) — собрана из YAML

**Что это:** замыкание — функция, которую `yaml-compiler.ts` собирает на старте из тех строк YAML, которые нельзя превратить в ключ индекса (`notIn`, `matches`). **Кто делает:** компилятор. **Где живёт:** только в памяти, в `CompiledFaPlan`. **Что читает:** Поток 1 — и только тех записей, которые отобрала маска.

`notIn` и `matches` в индекс не кладутся: им нужны сами строки. Компилятор оставляет их как **остаточную проверку** — замыкание, которое читает Поток 1 только для записей, отобранных маской. Это **не хардкод в каком-то файле**: на старте `yaml-compiler.ts` берёт ветку (d) из `architecture.yaml` и собирает замыкание из трёх её строк:

| Строка YAML (ветка (d), `architecture.yaml`) | Во что превращается |
| :--- | :--- |
| `kind: { in: [dimension, hash, number, percentage] }` | индексные ключи (стадия 2) **и** условие `kind ∈ TARGET_KINDS` — тот же список читается дважды: индексом для отбора, замыканием для точной проверки |
| `text: { notIn: ["0", "1px", "100%", …] }` | `EXCLUDED_TEXTS` — список переносится как есть, один в один |
| `prop: { notIn: [transition, transition-duration, …] }` | `EXCLUDED_PROPS` — то же |

Ниже — **что получилось после компиляции**, а не код, который кто-то написал. Измените список в YAML — при следующем запуске замыкание соберётся заново; в репозитории этого кода нет.

```typescript
// Сгенерировано yaml-compiler.ts из ветки (d) правила proper-values.
// Источник каждой строки — architecture.yaml.

// ← text: { notIn: [...] }            (architecture.yaml:1851)
const EXCLUDED_TEXTS = new Set(["0", "1px", "100%", "50%", "100vh", "100vw", "1fr", "50vh", "50vw", "0deg", "360deg"]);

// ← prop: { notIn: [...] }            (architecture.yaml:1856)
const EXCLUDED_PROPS = new Set([
  "transition", "transition-duration", "transition-delay", "transition-timing-function",
  "animation", "animation-duration", "animation-delay", "animation-timing-function", "animation-iteration-count",
  "flex", "flex-grow", "flex-shrink", "flex-basis", "order",
  "grid-row", "grid-row-start", "grid-row-end", "grid-column", "grid-column-start", "grid-column-end",
  "grid-area", "grid-template-columns", "grid-template-rows",
]);

// ← kind: { in: [...] }               (architecture.yaml:1850)
const TARGET_KINDS = new Set(["dimension", "hash", "number", "percentage"]);

// Обход — всегда один и тот же: путь из YAML (templates.any.declarations.any.literals.any)
// говорит, по чему идти; три проверки выше — что отсеять.
for (const template of templates) {
  for (const decl of template.declarations) {
    if (EXCLUDED_PROPS.has(decl.prop)) continue;
    for (const lit of decl.literals) {
      if (TARGET_KINDS.has(lit.kind) && !EXCLUDED_TEXTS.has(lit.text)) violations.push({ block: template, prop: decl.prop, text: lit.text });
    }
  }
}
```

#### 4.3. Исход по файлам и веткам

| Ветка `proper-values` | 201 `PromoBox` | 202 `PromoPanel` | 203 `PromoTag` |
| :--- | :--- | :--- | :--- |
| (a) `resolvedValues.any.valid = false` | — | — | — |
| (b) `unresolved.any.kind = absent` | — | — | **`gap`**: тема не несёт `offsets.tagGap` |
| (c) `unresolved.any.kind ≠ absent` | — | — | — |
| (d) литерал сырого типа | **10 match** (12 в индексе, `0` и `1px` отсёк `notIn`) | **—**: токены класса — не литералы | **`11`** в `calc(… * 11)` |
| (e) арифметика над путём темы | — | — | **`padding`**: `theme.offsets… * 11` |

**Индекс и фильтр — два разных числа.** В индексе у 201 двенадцать литералов: `18px`, `#f0f0f0`, `8px` (`Section`); `17px`, `#1a1a1a`, `0.4px` (`Title`); `14px`, `0`, `1px`, `3px`, `#00000020` (`Row`); `0.85` (`Label`) — по kind: dimension 7, hash 3, number 2. У `TrackButton` литералов нет. Остаточная проверка `text notIn ["0", "1px", …]` по Потоку 1 отсекает `0` и `1px` из `box-shadow` — и в match уходят **десять**.

Остальные правила на тех же записях:

| Правило | Что читает | 201 | 202 | 203 |
| :--- | :--- | :--- | :--- | :--- |
| `no-tailwind` | `framework.tailwind.classes.any.known = true` | — | **12 токенов** (11 уникальных) | — |
| `one-responsibility` | в одном файле `framework.css` и `framework.component = true` | **стиль-блоки и компонент в одном файле** | — | **то же** |
| `proper-documentation` | `framework.css.templates.any.comment = null` | **5 блоков без комментария** | — | — |

---

### Стадия 5. decision-maker — один match на правило и место

Verdict FA не сохраняется между прогонами: у FA нет `verdicts_cache`, поэтому всё, что вычислили стадии 3–4, живёт один `runSaga`.

**Кэш.** Читает: match правил из памяти (стадия 4). Пишет: **ничего** — у FA нет `verdicts_cache`, verdict не сохраняется между прогонами. Всё, что правило вычислило в стадиях 3–4, исчезает вместе с `runSaga`.

#### 5.1. Группировка

`evidence`, порог и Union-Find не вызываются. Match группируются по правилу и по `{what}`: у `proper-values (d)` `{what}` — стиль-блок. Десять литералов 201 (двенадцать в индексе минус `0` и `1px`, отсечённые `notIn`) лежат в четырёх блоках — четыре match, каждый перечисляет свои литералы. `dedupeBy` действует там, где правило его называет (`no-large-folders` — один match на папку).

#### 5.2. Где живут verdict

| Что | Где лежит | Живёт сколько |
| :--- | :--- | :--- |
| Записи (Поток 1), `PostingCSR`, `EdgeCSR` (Поток 2) | `index.sqlite` + `index.csr.bin` в `node_modules/.cache/md-code/` | между прогонами: пока файл и `architecture.yaml` не менялись, следующий прогон читает их готовыми |
| `resolution`, сущности, `usedIn` | только в памяти, на время `runSaga` | один прогон: это вывод из записей и связей, в базу не пишется |
| **Verdict** | только в памяти, на время `runSaga` | один прогон |

Verdict — **не индекс**. Это вывод текущего прогона: что правило ответило на записи + текущий `architecture.yaml`. Правка YAML меняет verdict, не тронув ни одной записи; правка записи меняет verdict, не тронув YAML.

#### 5.3. Verdict

Что в match, то и в verdict: у ветки (d) — стиль-блок и его литералы, у `no-tailwind` — токены, у `one-responsibility` — сущности файла. По одному на правило и место — десять строк по трём разбираемым правилам (`proper-values`, `no-tailwind`, `one-responsibility`); остальные правила на тех же записях (`proper-documentation` — пять блоков без комментария; `no-name-repeats-its-neighbours`, `no-props-drilling`, `place-where-it-called` — на этой четвёрке файлов срабатывают тоже) дают свои строки — здесь не разбираются. Поля — те же, что документ называет для FA: `rule`, ветка правила, `what`, найденное, `severity`.

```json
[
  { "rule": "proper-values", "entry": "d", "what": "Section",  "literals": ["18px", "#f0f0f0", "8px"],           "severity": "error" },
  { "rule": "proper-values", "entry": "d", "what": "Title",    "literals": ["17px", "#1a1a1a", "0.4px"],         "severity": "error" },
  { "rule": "proper-values", "entry": "d", "what": "Row",      "literals": ["14px", "3px", "#00000020"],         "severity": "error" },
  { "rule": "proper-values", "entry": "d", "what": "Label",    "literals": ["0.85"],                              "severity": "error" },
  { "rule": "no-tailwind",   "what": "PromoPanel", "classes": ["p-[14px]", "bg-[#fafafa]", "rounded-[5px]", "text-[19px]", "text-[#0d0d0d]", "tracking-[0.6px]", "flex", "gap-[10px]", "shadow-[0_1px_2px_#00000018]", "cursor-pointer", "opacity-95"], "severity": "error" },
  { "rule": "one-responsibility", "what": "PromoBox.tsx", "entities": ["styleBlock", "molecule"] },
  { "rule": "proper-values", "entry": "b", "what": "Label", "prop": "gap", "provider": "promoTheme", "severity": "error" },
  { "rule": "proper-values", "entry": "d", "what": "Label", "literals": ["11"], "severity": "error" },
  { "rule": "proper-values", "entry": "e", "what": "Label", "prop": "padding", "severity": "error" },
  { "rule": "one-responsibility", "what": "PromoTag.tsx", "entities": ["styleBlock", "atom", "constant"], "severity": "error" }
]
```

**Как verdict становится сообщением.** У FA нет пары, поэтому в `verdictsDelta` он не пишет: его verdict уходят из `runSaga` как `SagaOutput.diagnostics` — по одному `DiagnosticReportItem` на строку (тип — §1.4 единого документа). Место берётся из записи: `line` и `column` — это `lineStart` записи и столбец её имени.

| Поле `DiagnosticReportItem` | Откуда в verdict | Для `Section` |
| :--- | :--- | :--- |
| `fileKey` | файл записи | `packages/components/molecules/PromoBox/PromoBox.tsx` |
| `line`, `column` | `lineStart` записи, столбец имени | `4`, `7` |
| `endLine`, `endColumn` | `lineEnd` записи, конец её имени | `8`, `3` |
| `messageId` | правило и ветка — ключ текста из YAML `report` | текст `proper-values` для ветки (d) |
| `data` | то, что нашла ветка | `{ what: Section, literals: [18px, #f0f0f0, 8px] }` |

То же для остальных строк: `Title` 10:7, `Row` 16:7, `Label` 22:7 (201); `PromoPanel` 3:14 (202); `Label` 6:7 (203). Severity (`error`) ставит decision-maker по YAML — в сам `DiagnosticReportItem` оно не входит, его плагин прибавляет при `context.report()`.

```text
✖ proper-values: Section types a raw value into its CSS (18px, #f0f0f0, 8px) — packages/styles owns every offset, colour and size.
  packages/components/molecules/PromoBox/PromoBox.tsx:4:7
  How to fix: Read the value from the theme (theme.offsets…, theme.colors…, theme.border…).
```

#### 5.4. Сводная таблица

| Файл | Что написано | Что осталось в записи FA | Дало match | Не дало match — и почему |
| :--- | :--- | :--- | :--- | :--- |
| 201 `PromoBox` | 5 стиль-блоков, 12 деклараций, `<Badge />` из другого модуля | литералы по одному, `tag: styled.section`, `links[].module` | (d) ×4, `one-responsibility`, `proper-documentation` ×5 | `no-tailwind` — нет токенов класса |
| 202 `PromoPanel` | нативные теги, 12 токенов Tailwind | токены как написано, `known: true` | `no-tailwind` | (d) — токены не литералы; `proper-documentation` — нет стиль-блоков |
| 203 `PromoTag` | `${fontSize}`, `calc(${theme…} * 11)`, `theme.offsets.tagGap` | `pieces` трёх видов, `resolution` | (b), (d) на `11`, (e), `one-responsibility` | (d) на `font-size` — чтение имени, не литерал; (a) — всё валидно |

---

### Стадия 6. report — куда уходят verdict

**Кэш.** Читает: verdict из памяти (стадия 5). Пишет: **ничего** — у FA нет `verdicts_cache`, verdict не сохраняется между прогонами.

Verdict FA уходят из `runSaga` как `SagaOutput.diagnostics` (`fileKey, line, column, messageId, data`), а плагин делает две вещи: `context.report()` по каждому verdict и HTML-страницу (`htmlPayload` → `report/html`). FA в `verdictsDelta` не пишет — у него нет пары, `recordB` был бы пуст. В базе verdict FA не живёт.

---

---

### 1. Что было бы при одной канонической записи для CU и FA?

CU, чтобы сравнивать, стирает диалект: `p-[14px]` → `padding: 14px`, `1em` → `16px`, `styled.section` → `section`, а внутренности `<Badge />` разворачивает в дерево молекулы. Запись FA, прочитанная из такой формы, теряет ровно то, о чём спрашивают правила:

- `no-tailwind` не видит токенов — они стали декларациями;
- `proper-values (d)` даёт match на 202, хотя (d) судит литералы;
- `${fontSize}` и `$font-size-scss` становятся `16px` — чтение имени неотличимо от вписанного значения;
- `themeProvider` не находит `ThemeProvider` в `jsx[].tag`, `molecule` не находит `links[].module`;
- «пишет ли этот файл хост-тег» видит `<div>` атома как свои собственные.

### 2. Что значит «запись без текста»?

Без узлов AST и без тела файла. Строки остаются те и только те, что читает правило: имена, токены, значения, текст выражения (ветка (e) матчит его по `matches`).

### 3. Почему `resolution` не ключ индекса?

Его значение зависит от другого файла — от литералов темы. Проход по батчу из 200 файлов их не знает. Поэтому он пишется без `resolution`, а `resolution` считает `runSaga`, когда правило назвало провайдеров.

### 4. Почему сущность не присваивается в воркере?

`molecule` — это «компонент, который рендерит компонент из другого модуля», и спрашивается он после `section` и `themeProvider`. Порядок и ответ «нет» для всех предыдущих вопросов известны только когда все куски и все связи собраны. Воркер пишет, **что** в файле; `runSaga` решает, **каков** это кусок.

---

## Тёплый прогон: какая функция обновляет кэш

Всё, что выше, — холодный прогон: база пустая. Ниже — тёплый: база на диске есть (`index.sqlite` + `index.csr.bin`), и нужно пересчитать ровно то, что изменилось. На тех же четырёх файлах (201–204).

Все функции — из единого документа (§1.4, §2.3, §3.1–3.3). Имена и адреса — там.

### Что такое кэш и откуда L0–L4

**Кэш — это всё, что перечислено в таблице выше**, вместе. Документ (§2.1) называет это одной директорией кэша:

> Все четыре продукта разделяют одну директорию кэша `<root>/node_modules/.cache/md-code/`, содержащую два общих файла под управлением `@md-code/eslint-plugin/storage/`: авторитетную БД `index.sqlite` … и выровненный бинарный снимок `index.csr.bin`

(многоточие — сокращение оценки размеров; конец цитаты — §2.1, строка 412).

То есть «кэш» — не отдельная структура и не переменная в памяти. Это результат прошлого прогона, лежащий на диске: записи, индекс, связи, хеши слоёв, готовые match и verdict. Тёплый прогон — это «взять кэш с диска и пересчитать в нём только то, что устарело».

**Чтобы знать, что устарело, кэш хранит хеши.** Документ (§3.1) делит их на пять слоёв — дальше по тексту они всюду названы этими буквами:

> Механизм инкрементального обновления разделён на **файловый слой L0** (общий для всех правил, исполняется в `@md-code/eslint-plugin/rule/session.ts`), **общий слой L1 (нормализация)** — один на все четыре продукта: один кодек, один результат на файл, один хеш **без namespace** — и **продуктовые слои L2–L4** (у каждого продукта свои; хешируются в продукте единой функцией `@md-code/utils/hash/layer-hash.ts` и сравниваются с `layer_versions` в SQLite).

| Слой | Как в документе | Что это | Хеш | Где хранится | Кто создаёт |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **L0** | файловый слой | **не хеш, а проверка самих файлов**: изменился ли файл на диске. Две проверки: **L0a** — содержимое (`mtime_ms`, `size_bytes` → `content_hash`), **L0b** — экспортный граф (`exported_api_hash` + обратные рёбра) | нет | `files` в `index.sqlite` | плагин (`rule/session.ts`) |
| **L1** | нормализация | «какую версию ридеров и какие ридеры использовали, чтобы получить записи» — **общая для всех четырёх**, без префикса продукта | `l1Normalize` | `run_meta` (одно значение на всех) | общий кодек; хеш без namespace |
| **L2** | индекс | «какие ключи должны быть в индексе и связях» | `l2Index` | `layer_versions` | продукт |
| **L3** | фильтр и матчер | «какие фильтры, версии матчеров и гейты» | `l3Match` | `layer_versions` | продукт |
| **L4** | политика | «веса и пороги» (CU/EU/UU) или «лимиты, `actions`, политики YAML» (FA) | `l4Policy` | `layer_versions` | продукт |

Три продуктовых хеша вместе — это `NamespaceLayerHashes` (§1.4): `{ l2Index, l3Match, l4Policy }`; у каждого namespace своя строка в `layer_versions`, и это `prev` для `planNamespaceInvalidation`. Общий `l1Normalize` — один на всех, лежит в `run_meta`; его смена даёт `L1_FULL_NORMALIZE` всем четырём.

**Зачем так.** Слой — это ступень конвейера: L1 — записи, L2 — индекс, L3 — матчеры, L4 — решение. Хеш слоя говорит: «то, что эта ступень выдала в прошлый раз, ещё правильно». Не совпал — ступень и все нижестоящие пересчитываются; совпал — их результат читается из кэша готовым.

**Важно про буквы.** L — это буква из документа («слой», *layer*). Она не имеет отношения к уровням пакетов и к кэшу процессора, которые в документе названы теми же буквами (§1.2 и §2.2) — это две разные вещи, см. «Место в документе…» в конце.

**Дальше — три пути, и выбирает их `planNamespaceInvalidation`:**

- всё совпало → `CACHE_HIT`: загруженного достаточно, ничего не пересчитывается;
- изменился YAML или веса → `L4_POLICY_ONLY` / `L3_MATCH_AND_POLICY` / `L2_REINDEX_FROM_STREAM1`: записи остаются, пересчитываются verdict, маски или ключи;
- изменились файлы → `runSinglePassBatch` перепарсивает грязные, пишет дельту в загруженное, `index.csr.bin` пересобирается.

### Цепочка вызовов

Пользователь запускает lint по приложению. Управление идёт сверху вниз, каждая ступень — своя функция:

| # | Функция | Где лежит | Что делает |
| :--- | :--- | :--- | :--- |
| 1 | `createSagaRule` | `packages/eslint-plugin/rule/create-saga-rule.ts` | обёртка правила; вызывает `withSagaErrorHandler` и входит в сеанс |
| 2 | **`getOrRunSession`** | `packages/eslint-plugin/rule/session.ts` | **загружает готовый индекс**, если он есть: открывает WAL, читает `layer_versions`, проецирует `index.csr.bin` в память |
| 3 | `compileConfig` | продукт (`SagaRulePlugin`) | читает опции; считает вектор слоёв — `hashConfigLayer` для продуктовых `l2Index`, `l3Match`, `l4Policy` (`l1Normalize` — общий, считается один раз без namespace); отдаёт `normalizerTap` и, если есть, `reindexFromStream1` |
| 4 | **`planNamespaceInvalidation`** | `packages/eslint-plugin/rule/session.ts` | сверяет загруженное с текущим состоянием и **решает, с какого слоя начинать** — для каждого namespace отдельно |
| 5 | `runSinglePassBatch` | `packages/eslint-plugin/runner/index-runner.ts` | **только если план — `L1_FULL_NORMALIZE` или есть грязные файлы**: парсит их один раз, ведёт через тапы |
| 6 | `runSaga` | продукт | матч / правила / Decision Maker; возвращает `SagaOutput` |

Ступень 2 — это и есть начало тёплого прогона. Холодный начинается с пустой базы, и `getOrRunSession` находит только отсутствие `layer_versions`; тёплый — с загрузки. Ступень 5 может быть пропущена целиком.

### Что загружается из SQLite

`getOrRunSession` (§1.4, §2.1, §3.1) читает из `node_modules/.cache/md-code/` два файла:

| Что | Откуда | Как | Зачем |
| :--- | :--- | :--- | :--- |
| `PostingCSR` — ключи → записи | `index.csr.bin` | один последовательным чтением, `TypedArray` поверх буфера без копирования | поиск по ключам (`offsets`, `recordIds`, `counts`) — стадия 2 |
| `EdgeCSR` — общие отношения, прямые и обратные (один на все продукты) | `index.csr.bin` | то же | отношения всех восьми видов: `call` → `same-import`, `import` → `shared-usages`, `links[].module`; импортёры по `revOffsets` — стадия 2, L0b |
| `dfRanks`, `stopFlags` | `index.csr.bin` | то же | ранги редкости ключей, замороженные с прошлого прогона |
| `layer_versions` — продуктовые `l2Index`, `l3Match`, `l4Policy` по каждому namespace; `run_meta` — общий `l1Normalize` | `index.sqlite` | одна строка на namespace + одна запись на всех | это `prev` для `planNamespaceInvalidation` |
| `files` — `content_hash`, `exported_api_hash`, `mtime_ms`, `size_bytes` каждого файла | `index.sqlite` | построчно | L0a и L0b сверяют с ними текущие файлы |
| `record_blobs` — записи | `index.sqlite` | по одной, когда правилу нужна запись: `readBlob(recordId)` в `SagaStreamContext` | не держать все записи в памяти |
| `match_cache`, `verdicts_cache` | `index.sqlite` | при плане `CACHE_HIT` | готовые ответы CU/UU/EU |

Проверка целостности — по `csr_generation_hash` (§2.1): 64-байтный заголовок `index.csr.bin` несёт этот хеш, и он сверяется со значением в `run_meta`. Сошёлся — снимок читается как есть; нет — снимок атомарно пересобирается из SQLite (`.tmp` → rename).

### Что делает `planNamespaceInvalidation`

Вход: `prev` — вектор слоёв из `layer_versions`, `next` — только что посчитанный, `hasDirtyFiles`. Выход — один из пяти планов:

```typescript
// packages/eslint-plugin/rule/session.ts
planNamespaceInvalidation(l1Changed, prev, next, hasDirtyFiles)
  → "CACHE_HIT" | "L4_POLICY_ONLY" | "L3_MATCH_AND_POLICY" | "L2_REINDEX_FROM_STREAM1" | "L1_FULL_NORMALIZE"
```

План namespace: сначала общий `l1Changed` (один на прогон), затем `prev`/`next` его `NamespaceLayerHashes` — по первому несовпавшему слою план и называется. Что делает каждый слой, когда его хеш изменился:

| Слой | Где живёт результат слоя | Что пересчитывается, когда хеш изменился | План |
| :--- | :--- | :--- | :--- |
| **L1 — нормализация** | `record_blobs` (записи всех namespace) | общий слой: **кодек один раз на файл** (форма и отношения), затем **все активные тапы** пересобирают свои проекции; `l1Normalize` один на всех, поэтому план — у всех четырёх | `L1_FULL_NORMALIZE` |
| **L2 — индекс** | `postings`, `edges` → **`PostingCSR`**, **`EdgeCSR`** в `index.csr.bin` | продуктовые ключи пересобираются **из готовых записей** — `reindexFromStream1` читает `record_blobs`, без парсинга; общие отношения `edges` — одна копия, обновляется по изменениям | `L2_REINDEX_FROM_STREAM1` |
| **L3 — фильтр и матчер** | `match_cache` (CU/EU/UU); маски BitSet (FA) | пары заново прогоняются через матчеры; для FA пересобираются маски | `L3_MATCH_AND_POLICY` |
| **L4 — политика** | `verdicts_cache` (CU/EU/UU); verdict FA — только в памяти | `runSaga` отвечает по новым правилам на готовых match; ни TS, ни матчеры не вызываются | `L4_POLICY_ONLY` |
| всё совпало | — | ничего | `CACHE_HIT` |

**Что из этого инвертированный индекс.** `PostingCSR` — и есть инвертированный индекс (в старых примерах он назывался `InvertedCSR`: ключ → список записей). Его наполняет слой **L2**. `EdgeCSR` — граф связей, он рядом, в том же `index.csr.bin`. Записи (`record_blobs`) — слой **L1**: то, что файл написал. Match и verdict (`match_cache`, `verdicts_cache`) — результаты **L3** и **L4** у CU/EU/UU; у FA их нет — verdict считается каждый прогон.

Различаются — план называет **самый глубокий изменившийся слой**, и работа идёт с него вниз: изменился `l2Index` — за ним обязательно исполняются и матчеры, и политика, потому что новые ключи дают новые пары.

Грязные файлы находит не эта функция, а файловый слой **L0** плагина (§3.1), у которого нет хеша в векторе: **L0a** сравнивает `mtime_ms` и `size_bytes` с `content_hash` в `files`; **L0b** сравнивает `exported_api_hash` и, если экспорт изменился, идёт по обратным рёбрам `EdgeCSR.revOffsets` — прямые импортёры и barrel-реэкспортёры попадают в `dirtyFileIds` вместе с файлом.

### Сценарий 1. Ничего не изменилось

`dirtyFileIds` пуст, у каждого продукта `prev === next`. План — `CACHE_HIT`. `runSinglePassBatch` не вызывается, `ts-morph`-проект не создаётся. `runSaga` читает готовое: CU/UU/EU — `verdicts_cache`; FA — записи и маски те же, verdict он не хранит и собирает заново из готовых match (стадия 5) — без чтения исходников.

### Сценарий 2. Изменился исходник — `PromoBox.tsx`

Разработчик заменил `padding: 18px` на `padding: ${theme.offsets.content}`.

| Слой | Функция | Что происходит с 201 |
| :--- | :--- | :--- |
| L0a (файловый слой плагина) | `files` | `content_hash` не совпал → `dirtyFileIds = {201}` |
| L0b (файловый слой плагина) | `EdgeCSR.revOffsets` | `exported_api_hash` тот же → импортёры не добавляются |
| L1 — нормализация | `runSinglePassBatch(dirtyFileIds, activeTaps)` | 201 парсится **один раз**; нормальная форма каждого куска считается **один раз**; `tap.extract` вызывается у **каждого** активного тапа — FA, CU, UU, EU берут из неё свою проекцию и пишут по записи в `record_blobs` |
| L2 — индекс | тапы эмитят продуктовые ключи → `postings`; кодек — общие отношения → `edges`, одна копия на все четыре продукта | старые строки записи 201 удаляются, новые пишутся; `index.csr.bin` пересобирается атомарно (`.tmp` → rename) |
| L3 — фильтр и матчер | `runSaga` каждого продукта | FA: классификация, `resolution`, verdict — заново. CU: пересчитываются **пары с 201**, `match_cache` остальных пар переиспользуется |
| L4 — политика | — | `l4Policy` не менялся — не тронут |

Фиксация — в плагине: `Single-Writer SQLite TX commit + atomic index.csr.bin` (§1.4, «Шаг 6. Результат фиксируется» — тот же шестой шаг и в едином документе, и здесь стадия 6).

**Кто триггерит CU, UU, FA.** Никто по отдельности. Изменение файла находит L0a — общий слой плагина. Дальше `runSinglePassBatch` ведёт **все** активные тапы через один `SourceFile`; продукт получает `changedFileIds` в `SagaStreamContext` и сам не знает, что файл менялся. Почему так: один парсинг вместо четырёх, и одна точка, где пишется база.

#### Если изменился экспорт

В 201 добавили `export const PromoTitle = …`. `exported_api_hash` меняется → L0b находит импортёров по `revOffsets` → они попадают в `dirtyFileIds` вместе с 201 → всё выше повторяется для них.

### Сценарий 3. Изменился `architecture.yaml`

`compileConfig` FA пересчитывает вектор. Какой слой изменился — зависит от того, **что** правили в YAML:

| Что правили | Какой хеш изменился | План | Перепарсивание |
| :--- | :--- | :--- | :--- |
| **`rules`**: сообщения, `code`, лимиты (`gt: 200` → `250`), матрица `actions` | `l4Policy` | `L4_POLICY_ONLY` — записи и индекс те же, `runSaga` отвечает по новым правилам | **нет** |
| **`rules`**: `ignore`, `where`, `when` | `l3Match` + `l4Policy` | `L3_MATCH_AND_POLICY` — маски BitSet пересобираются по новым гейтам | **нет** |
| **`rules`**: новый предикат по **уже прочитанным** полям — например `comment: { isNull: true }` | `l2Index` + `l4Policy` | `L2_REINDEX_FROM_STREAM1` — **`reindexFromStream1`** читает готовые `record_blobs` и эмитит новый ключ. `runSinglePassBatch` не вызывается | **нет** |
| **`entities`**: `infer` по уже прочитанным полям | `l2Index` + `l4Policy` | то же: классификация идёт в `runSaga` по записям | **нет** |
| **Новый путь, которого в записи нет** — правило читает `framework.test.runner`, а ридер тестов не был включён | `l1Normalize` (capabilities) + `l2Index` + `l4Policy` | `L1_FULL_NORMALIZE` — общий слой (форма и отношения) пересчитывается **кодеком один раз на файл**, и в том же проходе **все четыре тапа** пересобирают проекции: `l1Normalize` один на всех | да, один раз |

`aliases` меняет резолвинг путей → пересобираются рёбра `EdgeCSR` (слой L2 — индекс). `nodes` меняет дерево папок → `location.node` пересчитывается в `runSaga`.

Почему правка YAML не трогает CU/UU/EU: **продуктовые** слои считаются на продукт — изменился `l4Policy` FA, пересчитывается FA. Исключение — **L1 (нормализация)**: она общая, её правка (новая capability, версия кодека) задевает все четыре.

### Сценарий 4. Изменилась версия кодека (нормализатора)

Кодек один на всех — `@md-code/utils/normalize/` (общий слой без префикса, §1.2). Выпустили новую версию с новым кодеком styled-блоков: `l1Normalize` меняется **у всех продуктов** — это одна и та же версия кодека. План для каждого namespace — `L1_FULL_NORMALIZE`. `runSinglePassBatch` вызывает кодек **один раз на файл**, проекцию берёт каждый тап: запись переписывается у каждого продукта.

Если capability включил только FA (например, `framework.test.runner`, §3.3 «Случай 4c»), L1 всё равно **одна на всех**: `l1Normalize` — общий хеш без namespace, он меняется у всех четырёх → `L1_FULL_NORMALIZE` каждому, и в том же проходе все четыре тапа пересобирают проекции.

### Пересчёт на нашей четвёрке файлов

| Что изменилось | `runSinglePassBatch` | Записи | Индекс | `runSaga` |
| :--- | :--- | :--- | :--- | :--- |
| ничего | не вызывается | — | — | из прошлого прогона |
| `PromoBox.tsx` (тело) | 201 — кодек один раз, затем четыре тапа | 201 — fa, cu, uu, eu | продуктовые постинги 201; общие рёбра 201 — одна копия | FA — заново; CU — пары с 201 |
| `PromoBox.tsx` (экспорт) | 201 + импортёры | те же | те же | те же |
| `promo.ts` (тема) | 204 | 204 | постинги 204 | FA: `resolution` записи 203 — заново |
| YAML: `gt: 200` → `250` | не вызывается | — | — | FA — по новым правилам |
| YAML: новый `comment isNull` | не вызывается | — | ключ через `reindexFromStream1` | FA — заново |
| YAML: включён ридер тестов | все файлы: кодек один раз, проекции — все четыре тапа | `record_blobs` всех четырёх | `PostingCSR` всех четырёх; `EdgeCSR` — общий | все четыре продукта |
| версия кодека (общая для всех) | все файлы: кодек один раз, проекция — у каждого продукта | `record_blobs` всех четырёх | `PostingCSR` всех четырёх; `EdgeCSR` — общий | все четыре продукта |
