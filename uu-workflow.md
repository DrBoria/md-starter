# UU: `calcScore` в двух записях — от исходника до вердикта

Разберём сквозной прогон **utils-uniqueness (UU)** на двух функциях из `duplicates.md`: одной и той же логике, написанной двумя способами. Что попадает в запись, что теряется, как пара отбирается, чем матчеры считают разницу и как `evidence` превращает её в вердикт.

В отличие от FA, UU **сравнивает пару** и считает сходство: у него есть `evidence`, порог `threshold` и Union-Find. FA судит один файл по правилу; UU судит **два файла друг против друга**.

Имена полей — из `architecture.yaml` и из нормализатора UU. Чисел-хешей здесь нет.

Разбор идёт по шести стадиям единого каркаса (документ, строка 5): `normalize → index → filter → matcher → decision-maker → report`. Каждая стадия открывается строкой **Кэш** — что она читает из кэша и что в него пишет.

#### Где что лежит: кэши, слои, три места

Всё, что появляется в разборе, лежит в **одном кэше** — директории `node_modules/.cache/md-code/` с двумя файлами, `index.sqlite` и `index.csr.bin` (документ §2.1), — кроме того, что живёт один прогон в памяти. Кэш делится на **слои L0–L4** (документ §3.1): файловый слой плагина и четыре продуктовых слоя — нормализация, индекс, фильтр и матчер, политика.

| Место | Кэш / слой | Что это физически | Что там лежит | Кто пишет | Кто читает |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Поток 1** — записи | кэш `index.sqlite`, слой **L1** (нормализация) | таблица `record_blobs`; каждая запись — блоб `msgpackr` + `zstd` | **проекции одной нормальной формы** — по одной на продукт под своим `namespace_id`: у UU — мультимножества тела функции | кодек считает форму один раз на файл; тап UU берёт из неё свою проекцию; один проход на батч | матчеры (`runSaga`), через `readBlob(recordId)`; читается по одной, целиком в память не грузится |
| **Поток 2** — индекс | кэш `index.csr.bin`, слой **L2** (индекс) | `PostingCSR`: TypedArray в памяти, снятый с диска | только **ключи → номера записей** | тап эмитит ключи; плагин собирает CSR | отбор пар (маски BitSet) |
| **Поток 2** — отношения | кэш `index.csr.bin`, слой **L2** | `EdgeCSR`: тот же снимок | **отношения между кусками**, восемь видов (§2.5) | плагин | все четыре продукта, каждый своё; UU — `shared-usages` по `import` |
| **Кэш файлов** | слой **L0** (файловый, плагина) | таблица `files` в `index.sqlite` | `content_hash`, `exported_api_hash`, `mtime_ms`, `size_bytes` | плагин (`rule/session.ts`) | тёплый прогон |
| **Кэш match** | слой **L3** (фильтр и матчер) | `match_cache` в `index.sqlite` | match каждой пары — **у UU есть** | `runSaga` UU | Decision Maker; при смене весов переиспользуется |
| **Кэш вердиктов** | слой **L4** (политика) | `verdicts_cache` в `index.sqlite` | балл и вердикт пары — **у UU есть** | `runSaga` UU | тёплый прогон при `CACHE_HIT` |
| **Только память** | не кэш: один прогон | объекты на время `runSaga` | маски BitSet отбора пары | `runSaga` UU | → `SagaOutput` |

У UU **есть** `match_cache` и `verdicts_cache`: он считает по паре, и это дорого — не считать заново.

На каждом шаге ниже первая строка — **Кэш**: что этот шаг читает из кэша и что в него пишет.

#### Структуры хранения

Те же, что в едином документе (§2.1): одиннадцать таблиц в `index.sqlite` и два TypedArray-представления в `index.csr.bin`. Других структур нет. Здесь — какие из них трогает UU и что в них лежит для пары `calcScore` A (запись 301) и B (запись 302).

**`index.sqlite` — таблицы:**

| # | Таблица | Ключ | Что лежит для UU | 301 | 302 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2 | `namespaces` | `namespace_id` | продукт `uu` | 1 строка | |
| 3 | `layer_versions` | `namespace_id` | продуктовые хеши L2–L4 UU; `l1Normalize` — общий, один на всех, лежит в `run_meta` | 1 строка | |
| 4 | `files` | `file_id` | хеши файлов | `calcScore.ts` | `calcScoreSwitch.ts` |
| 5 | `records` | `record_id` | описатель записи | строка 301: `local_key = calcScore`, `kind_code = 262`, `kind.own.is = FunctionDeclaration` — имя вида строкой из словаря, код — тот же словарь числом | строка 302 |
| 6 | `record_blobs` | `record_id` | тело записи: `signature`, `unigrams`, `leaves`, `calls`, `steps` | блоб 301 | блоб 302 |
| 7 | `posting_dict` | `feature_id` | ключи `uu:*` | по одному `feature_id` на ключ | |
| 8 | `postings` | `namespace_id`, `feature_id`, `record_id` | ключ → запись → кратность | `uu:cf:step:if` → 301, count 3 | `uu:cf:step:if` → 302, count 7 |
| 9 | `edges` | `src_file_id`, `src_record_id`, `dst_file_id` (NULL — цель вне репозитория), `target_symbol`, `edge_kind`, `subkind`, `flags`; **без `namespace_id`** | отношения между кусками — общие, одно ребро на все продукты; `edge_kind` — одно из восьми (§2.5) | **нет рёбер между 301 и 302**; у каждой записи есть исходящие `call` (`Math.pow`, `Math.sqrt`, `Math.abs`, `Math.round` — те же имена, что в ключах `uu:ast:call:*`) | то же |
| 10 | `match_cache` | `namespace_id`, `l3_match_hash`, `record_a`, `record_b` | match пары | одна строка: `(1, h_L3, 301, 302)` | |
| 11 | `verdicts_cache` | `namespace_id`, `l4_policy_hash`, `record_a`, `record_b` | verdict пары | одна строка: `(1, h_L4, 301, 302)`, `score`, `tier` | |

Таблицы 1 (`run_meta`) UU не трогает — это метки прогона; в ней же лежит общий `l1_norm_hash` — один хеш L1 (нормализация) на все четыре продукта (§3.1).

**`index.csr.bin` — TypedArray (снимок таблиц 7–9):**

| Представление | Поле | Тип | Длина | Для UU |
| :--- | :--- | :--- | :--- | :--- |
| `PostingCsrView` | `keyHashes` | `BigUint64Array` | `featureCount` | `blake2b64` каждой строки `uu:*` |
| | `offsets` | `Uint32Array` | `featureCount + 1` | границы среза; на двух записях — `[0, 2, 4, …]` |
| | `recordIds` | `Uint32Array` | `postingCount` | `[301, 302, 301, 302, …]` |
| | `counts` | `Uint16Array` | `postingCount` | `[1, 1, 3, 7, …]` — кратность ключа в записи |
| | `dfRanks` | `Uint32Array` | `featureCount` | ранг редкости ключа |
| | `stopFlags` | `Uint8Array` | `featureCount` | `posting_dict.is_stop` |
| `EdgeCsrView` | `fwdOffsets`, `dstNodeIds`, `edgeMeta`, `labelIds`, `revOffsets`, `revSrcIds`, `revEdgeIdx` | `Uint32Array` | `nodeCount + 1`, `edgeCount` | исходящие `call` записей 301 и 302 к `Math.*`; между 301 и 302 рёбер нет |

Запись читается из `record_blobs` через `readBlob(recordId)` только тогда, когда её назвала маска BitSet, построенная по `PostingCsrView`.

---

### Исходные данные

**1. `packages/utils/score/calcScore.ts` (`record_id = 301`) — цепочка `if / else` и тернарники**

```ts
function calcScore(base: number, factor: number, bonus: number, penalty: number): number {
  let result = base * factor + Math.pow(bonus, 2) - Math.sqrt(Math.abs(penalty));

  if (result > 100 && factor >= 1.5) {
    result = result * 0.85 + (bonus > 10 ? bonus * 1.2 : bonus * 0.8);
  } else if (result > 50 && result <= 100) {
    result = result + (penalty < 0 ? Math.abs(penalty) * 0.5 : -penalty * 0.3);
  } else if (result <= 50 && base > 20) {
    result = (result < 0 ? 0 : result) * (factor > 1 ? factor : 1 / factor);
  } else {
    result = base > 0 ? base * 0.5 + bonus - penalty : 0;
  }

  return result > 200 ? 200 : result < 0 ? 0 : Math.round(result * 100) / 100;
}
```

**2. `packages/utils/score/calcScoreSwitch.ts` (`record_id = 302`) — `switch (true)` и временные переменные**

```ts
function calcScore(base: number, factor: number, bonus: number, penalty: number): number {
  let result = base * factor + Math.pow(bonus, 2) - Math.sqrt(Math.abs(penalty));

  switch (true) {
    case result > 100 && factor >= 1.5: {
      let bonusPart;
      if (bonus > 10) {
        bonusPart = bonus * 1.2;
      } else {
        bonusPart = bonus * 0.8;
      }
      result = result * 0.85 + bonusPart;
      break;
    }
    case result > 50 && result <= 100: {
      if (penalty < 0) {
        result = result + Math.abs(penalty) * 0.5;
      } else {
        result = result - penalty * 0.3;
      }
      break;
    }
    case result <= 50 && base > 20: {
      let safeResult;
      if (result < 0) {
        safeResult = 0;
      } else {
        safeResult = result;
      }

      let multiplier;
      if (factor > 1) {
        multiplier = factor;
      } else {
        multiplier = 1 / factor;
      }

      result = safeResult * multiplier;
      break;
    }
    default: {
      if (base > 0) {
        result = base * 0.5 + bonus - penalty;
      } else {
        result = 0;
      }
      break;
    }
  }

  if (result > 200) {
    return 200;
  } else if (result < 0) {
    return 0;
  } else {
    return Math.round(result * 100) / 100;
  }
}
```

Обе функции дают одно и то же число на любых входах: A сворачивает ветку в тернарник, B разворачивает его в `if / else` с промежуточной переменной. 15 строк против 58.

---

### Стадия 1. normalize — что функция написала → запись UU (Поток 1)

**Кэш.** Читает: `files` (слой L0) — что изменилось; на холодном прогоне — ничего. Пишет: `record_blobs` в `index.sqlite` (слой L1, кэш `index.sqlite`) — по одной строке на функцию: проекция нормальной формы для UU, сжатая `msgpackr` + `zstd`.

Один проход `ts-morph` по файлу. Дальше — две разные работы, и делает их не один и тот же участник (единый документ §1.2, §2.3, §2.6):

- **общий слой строит кодек `@md-code/utils/normalize/` — один раз на файл, до любого продукта**: слой 1 (как написано) и слой 2 (нормальная форма) каждого куска **и отношения куска** (`call` к `Math.pow`, `import` и т. д.). У результата нет префикса и нет `namespace_id` — он один и тот же для CU, UU, EU и FA. Вызывает кодек IndexRunner плагина, не тап.
- **продуктовый слой строит тап UU — проекцию готовой формы под вопрос матчеров** (слой 3), и только её. Тап не парсит, не нормализует и отношений не считает.

1. **Слой 1 — как написано.** Читаются **каждая** функция (вид узла — из `ts.SyntaxKind`) и её тело как написано: имена, виды узлов, текст.
2. **Слой 2 — нормальная форма и отношения.** Тело функции приводит к виду **один раз на файл** stateless-кодек `ts-canonical-ir.ts` — общий для всех продуктов (единый документ §2.5). Ступень эквивалентности — три правила: условное присваивание (`c ? a : b` и `if (c) x = a; else x = b;`) → один узел `SELECT`; условный возврат — **тернарник есть `if` + `return`**: `return c ? a : b;` и `if (c) { return a; } else { return b; }` → один узел, у `return` с выбором выходов столько, сколько листьев; одноразовая переменная подставляется, `x + (-y)` становится `x - y`; `break;` в конце ветки `switch` — синтаксис, не шаг. Сколько слов `return` **написано** — знает слой 1, не форма; его читает только правило FA (единый документ, «Пример 5 (FA)»). Каждый узел формы несёт `origin` — ссылку на строку оригинала. Тот же вызов возвращает отношения куска: `call` без подвида к `Math.*` (цель — глобальный объект).
3. **Слой 3 — проекция UU.** Из **готовой** формы берутся четыре представления — по одному на матчер: `signature`, `structure`, `ast`, `control-flow`. Запись — **не дерево**: дерево, текст файла и места объявлений в неё не входят, остаются только мультимножества. Отношения тап не трогает: они уже посчитаны и уйдут в `edges` общими.

#### 1.1. Что из исходника куда попадает

| Что в исходнике | `steps` | `unigrams` | `leaves` / `calls` |
| :--- | :--- | :--- | :--- |
| `function calcScore(…)` | — | — | `signature.name` |
| `base: number, factor: number, …` | — | — | `signature.params[]` |
| `): number {` | — | — | `signature.returns[]` |
| `let result = …` | `var:let` | `var-decl 1` | имя переменной **теряется** |
| `result = …` | `assign` | — | что присваивали — **теряется** |
| `Math.pow(bonus, 2)` | `call` | — | `calls["Math.pow"]`, `member:pow`, `lit:2` |
| `result > 100` | `bin` | `bin` | `bin:>`, `lit:100` |
| `result * 0.85` | `bin` | `bin` | `bin:*`, `lit:0.85` |
| `bonus > 10 ? bonus * 1.2 : bonus * 0.8` | **`cond`** | `cond` | — |
| `if (…) {…} else if (…) {…}` | **`if`**, `if`, `if` | `if 3` | — |
| `return …` | `return` | `return` | — |
| комментарий, пустые строки | — | — | **потеряны** |

**Отношения `calcScore`.** Из тела наружу уходят только вызовы `Math.*` — `call` без подвида, цель `global#Math.pow` (так же `Math.sqrt`, `Math.abs`, `Math.round`). Локальные присваивания (`result = …`) и чтения локальных имён — **не** рёбра: они остаются в нормальной форме тела (`CanonicalFunctionIR.assignments`). Это не работа продукта UU — то же самое считает кодек уровня 1 и для FA, и для любого другого продукта.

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

**Отношений куска в записи нет.** Они общие (`import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`; §2.5): их считает кодек уровня 1 один раз на файл вместе с нормальной формой, и пишет их IndexRunner в `edges` без `namespace_id` — мимо тапов. Тап UU их не видит и не возвращает; в `EmittedRecord` поля для них нет.

#### 1.3. Записи 301 (A) и 302 (B) — `EmittedRecord` тапа UU

| Поле `form` | 301 (A) | 302 (B) | Одинаково? |
| :--- | :--- | :--- | :--- |
| `signature` | `calcScore(base:number, factor:number, bonus:number, penalty:number): number` | то же | **да** |
| `calls` | `{Math.pow 1, Math.sqrt 1, Math.abs 2, Math.round 1}` | то же | **да** |
| `leaves` — операторы | `> ×7, < ×3, <= ×2, >= ×1, && ×3, * ×9, + ×4, - ×2, / ×2` | `> ×7, < ×3, <= ×2, >= ×1, && ×3, * ×9, + ×4, - ×3, / ×2` | **почти**: только `-` — 2 против 3 |
| `leaves` — литералы | `2, 100 ×4, 1.5, 0.85, 10, 1.2, 0.8, 50 ×2, 0.5 ×2, 0.3, 20, 0 ×7, 200 ×2, 1 ×2` | **то же самое** — 27 вхождений, 14 уникальных, каждый счёт совпадает | **да** |
| `unigrams` — ветвления | `if 3`, `cond 7`, `switch 0` | `if 7`, `cond 0`, `switch 1` | **нет**: записано иначе |
| `unigrams` — объявления | `let 1` | `let 4` | **нет**: временные переменные |
| `steps` | 24 шага: `var:let, bin, call, bin, bin, call, bin, if, assign, cond, bin, …` | 52 шага: `var:let, bin, call, bin, bin, call, bin, switch, case, var:let, if, assign, …` | **нет**: длина и слова |

Что показывают две записи рядом: сигнатура, вызовы и **все литералы** — одинаковые; операторы — тоже, кроме `-` (2 против 3: B пишет `result - penalty * 0.3`, A — `result + (-penalty * 0.3)`). Расходится **только** то, как записано ветвление (`if` 3/7, тернарник 7/0, `switch` 0/1) и сколько временных переменных (`let` 1/4). Функции — дубликат, который отличается **только формой записи**; нормальная форма (слой 2) приводит обе записи к одному виду.

#### 1.4. Канонизация: тернарник и `if` — один узел

Это случай одного вида исходника — тела функции. Что единое и что нет для остальных видов (вид узла, сущность, значение в CSS, токен класса, разметка) и кто из четырёх продуктов что читает — единый документ §2.6. Правило одно на все виды: слой 1 пишет имя из словаря парсера как написано, слой 2 считает один кодек на вид исходника, канонизация — две ступени. Здесь — ступени на теле `calcScore`.

Нормализатор называет шаг по имени вида узла один в один. Имя — не наше: это словарь парсера (`ts.SyntaxKind` у ts-morph), запись берёт его строкой как написано. Вторая ступень — нормальная форма:

Формат тот же, что в едином документе §2.5: запись A, запись B, ступень (E — эквивалентность, C — близость, N — не то), во что превращается каждая, evidence.

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `x = c ? a : b;` | `if (c) { x = a; } else { x = b; }` | **E** | `SELECT` ×1 | `SELECT` ×1 | 1.0 |
| 2 | `return c ? a : b;` | `if (c) { return a; } else { return b; }` | **E** | `RETURN` ×2 (выхода) + `SELECT` ×1 | `RETURN` ×2 + `SELECT` ×1 | 1.0 |
| 3 | `return c ? a : c2 ? b : e;` | `if (c) { return a; } else if (c2) { return b; } else { return e; }` | **E** | `RETURN` ×3 (выхода) + `SELECT` ×2 | `RETURN` ×3 + `SELECT` ×2 | 1.0 |
| 4 | `while (c) {…}` | `for (; c;) {…}` | **E** | `LOOP{while}` | `LOOP{while}` | 1.0 |
| 5 | цепочка `if / else if` с телом-операторами | `switch (x) {…}` | **C** | `BRANCH{if}` | `BRANCH{switch}` | **0.8** |
| 6 | `<b>x</b>` | `<strong>x</strong>` | **E** | `strong` | `strong` | 1.0 |
| 7 | `<article>` | `<div>` | **C** | `article` | `div` | **0.7** |
| 8 | `<h2>` | `<div>` | **C** | `h2` | `div` | **0.2** |
| 9 | `<section>` | `<div>` | **N** | `section` | `div` | **0** |

Строка 5 — близость, а не эквивалентность: у `switch` есть fallthrough, `break` и своя область видимости кейса. В слое 1 тернарник (`ConditionalExpression`) и `if` (`IfStatement`) — разные имена из словаря парсера, и так и должно быть: это оригинал. В слое 2 они дают один узел — это одна конструкция, выбор одного из двух значений. Между A и B поменялось ровно это: `switch` / `if` / тернарник; всё остальное — те же вызовы, операторы, литералы, та же сигнатура.

**Как должно быть.** Канонизация — две ступени, и путать их нельзя: эквивалентность (строки 1–4, 6) даёт **один узел**; близость (5, 7, 8) оставляет **два узла** одного семейства со значением из таблицы (`utils/normalize/ast/kind-closeness.ts`, `utils/normalize/markup/tag-closeness.ts`); `<section>` и `<div>` — не близки: в таблице записи нет. Тогда при поиске совпадений тернарник и `if`-с-присваиванием стоят **рядом**, `switch` и `if` — **чуть дальше**, `switch` и `for` — **далеко**.

#### 1.5. Где лежит результат стадии

Нормальная форма жила только внутри вызова кодека — один раз на файл, до тапов, — в базу она не пишется. Пишется её проекция для UU: кодируется `msgpackr`, сжимается `zstd` (уровень 1), уходит строкой в `record_blobs` под пространством имён `uu`. Одна строка `record_blobs` — `record_id`, `form_hash`, `form_blob`.

**Как запись читается обратно.** Поток 2 (`index.csr.bin`) при открытии сессии читается **целиком одним куском**: один `ArrayBuffer`, TypedArray поверх него, без копирования и без распаковки — там уже числа. Поток 1 в память не грузится: запись читается **по одной**, и только когда её назвала маска. `readBlob(recordId)` из `SagaStreamContext` достаёт строку, распаковывает `zstd`, декодирует `msgpackr` и возвращает объект. Для пары `calcScore` это два вызова — 301 и 302, — хотя в индексе их окружают записи всего репозитория. Отдельного «кэша записей в памяти» нет.

В том же проходе из **той же** нормальной формы `calcScore` проецируют тапы FA, CU и EU: FA берёт `calls`, `returns`, `branches`, `assignments` и слой 1 (`kind`), EU — вид узла сущности, CU эту запись не читает. Для `calcScore` это значит: `branches` в записи UU и `branches` в записи FA — из одной формы, а не два раза посчитаны. Один парсинг, одна форма, четыре проекции.

---

### Стадия 2. index — инвертированный индекс и отбор пары (Поток 2)

**Кэш.** Читает: `index.csr.bin` (слой L2) — `PostingCSR` и `EdgeCSR`. Пишет: продуктовые ключи записей 301 и 302 в `postings` (их эмитит тап UU) и **общие отношения** в `edges` (их посчитал кодек уровня 1 один раз на файл, без `namespace_id`, и пишет их IndexRunner — мимо тапов); снимок пересобирается.

#### 2.1. Откуда берутся ключи

У UU, как у CU и EU, ключи объявлены в `index/spec.ts` продукта — а не собраны из YAML, как у FA. Но и здесь **своего списка видов нет**: ключ строится из того, что уже лежит в нормальной форме, а имена в нём — из тех же словарей. Ключ — `uu:<категория>:<вид>:<имя>` → `blake2b64`, где `<вид>` и `<имя>` взяты у парсера, а не из перечня в коде. Откуда берутся имена и где лежит каждый нормализатор — единый документ §1.2, «Словари и нормализаторы».

| Часть ключа | Откуда | Пример |
| :--- | :--- | :--- |
| `<категория>` | вопрос продукта: `sig`, `structure`, `ast`, `cf` | `structure` |
| `<вид>` | вид узла из словаря `ts.SyntaxKind` — как написано | `IfStatement` |
| `<имя>` | имя из нормальной формы: вызов, оператор, литерал, тип | `Math.pow`, `>`, `100`, `number` |

Разница с FA — только в том, **кто объявляет** ключи: FA их собирает компилятор из YAML, у UU они записаны в `spec.ts`. Словарь один и тот же, имена одни и те же, второй таблицы «вид → слово» нет ни там, ни там.

#### 2.2. Что эмитит проход

| Строка-ключ | 301 | 302 |
| :--- | :--- | :--- |
| `uu:cf:step:if` | 3 | 7 |
| `uu:cf:step:return` | 1 | 3 |
| `uu:cf:step:switch` | — | 1 |
| `uu:ast:call:Math.pow` | 1 | 1 |
| `uu:ast:call:Math.sqrt` | 1 | 1 |
| `uu:ast:call:Math.abs` | 2 | 2 |
| `uu:ast:call:Math.round` | 1 | 1 |
| `uu:ast:operator:>` | 7 | 7 |
| `uu:ast:operator:<=` | 2 | 2 |
| `uu:ast:operator:&&` | 3 | 3 |
| `uu:ast:literal:100` | 4 | 4 |
| `uu:ast:literal:0.85` | 1 | 1 |
| `uu:sig:paramType:number` | 4 | 4 |
| `uu:sig:returnType:number` | 1 | 1 |
| `uu:sig:name:calcScore` | 1 | 1 |
| `uu:structure:IfStatement` | 3 | 7 |
| `uu:structure:ConditionalExpression` | 7 | 0 |
| `uu:structure:SwitchStatement` | 0 | 1 |
| `uu:structure:VariableDeclaration` | 1 | 4 |

Три последние строки — вид узла **как написано** (слой 1): тернарник `7 / 0`, `switch` `0 / 1`, `let` `1 / 4`. По ним записи разные — и это правильный ответ про **запись**: так и написано. В нормальной форме (слой 2, §1.4) почти все эти расхождения снимаются: тернарник и `if`-с-присваиванием — один `SELECT`, `return`-с-тернарником и `if / else`-с-`return` — один `RETURN` с тремя выходами, времянки подставлены. Остаются два разных факта: у B есть `switch` (у A эта развилка — тернарник) и одно лишнее `let`.

#### 2.3. Картинка индекса

`PostingCSR` — TypedArray в памяти: `keyHashes`, `offsets`, `recordIds`, `counts` (+ `dfRanks`, `stopFlags`). При старте тёплого прогона он читается одним куском из `index.csr.bin`; в SQLite то же лежит построчно в `posting_dict` (ключи) и `postings` (ключ → запись). При расхождении `csr_generation_hash` снимок пересобирается из SQLite. Никаких строк и значений в нём нет — только 64-битный хеш ключа и номера записей. Показан фрагмент для двух ключей пары — остальные ключи лежат так же:

```javascript
// PostingCSR в RAM: порядок строк — как в таблице выше
offsets   = [0, 2, 4, …]                 // ключ 0 — uu:sig:name:calcScore, ключ 1 — uu:cf:step:if, …
recordIds = [301, 302,  301, 302, …]
counts    = [  1,   1,    3,   7, …]
```

Ключ `uu:sig:name:calcScore` лежит между `offsets[0] = 0` и `offsets[1] = 2`: обе записи, по одному разу. Ключ `uu:cf:step:if` — между `offsets[1] = 2` и `offsets[2] = 4`: запись `301` с кратностью 3, запись `302` с кратностью 7. Длина `offsets` всегда на единицу больше числа ключей.

#### 2.4. Поиск по индексу — BitSet

Маска BitSet — по одному биту на каждую запись репозитория; живёт в памяти, пока исполняется один отбор, и никуда не пишется. Один ключ — одна маска: берётся срез `offsets[i] … offsets[i+1]`, из него читаются `recordIds` и ставятся биты. Здесь — для каждой записи 301 строится маска её ключей, для 302 — своя, и они пересекаются через `AND`. **Где лежит:** только в памяти, на время `runSaga`.

```text
301: uu:sig:name:calcScore, uu:ast:call:Math.pow, uu:ast:operator:>, …   →  маска A
302: uu:sig:name:calcScore, uu:ast:call:Math.pow, uu:ast:operator:>, …   →  маска B
                                                                      AND
общие ключи: 15 из 16 — пересечение масок  →  пара (301, 302) уходит в стадию filter
```

**Пара отбирается по пересечению.** У 301 и 302 15 из 16 общих ключей (не общий только `uu:cf:step:switch` — есть лишь у B); пересечение масок даёт пару `(301, 302)`, она уходит в стадию `filter`.

**Что здесь нет.** Ни одного числа `0.85`, ни одного имени переменной `result` — только ключи наличия и кратности.

#### 2.5. Связи — `EdgeCSR`

`EdgeCSR` лежит рядом с `PostingCSR`, в том же `index.csr.bin`; в SQLite — таблица `edges`. Это направленный граф отношений между кусками, по ребру на каждое отношение куска к другому куску; обход в обе стороны — прямой (`fwdOffsets`) и обратный (`revOffsets`).

**Словарь отношений один для всего языка** (единый документ §4.3): `import`, `typeImport`, `export`, `declare`, `call`, `read`, `mutate`, `assign`. Своих имён рёбер у UU нет, и рёбер своих у него нет тоже: отношения — часть нормальной формы, их считает кодек `@md-code/utils/normalize/ast/` **один раз на кусок** и пишет IndexRunner в общую таблицу `edges` без `namespace_id` (единый документ §2.6 «Отношения — часть нормальной формы»). UU их только читает.

**Отношения `calcScore`.** У каждой записи (301 и 302) есть исходящие `call` — `Math.pow`, `Math.sqrt`, `Math.abs`, `Math.round`: те же имена, что матчер `ast` читает ключом `uu:ast:call:Math.pow`. Цели — глобальный объект, поэтому в `target_symbol` они записаны как `global#Math.pow` и `dst_file_id` пуст. Локальные присваивания (`result = result * 0.85 + …`) ребром не являются — они остались в нормальной форме тела (`CanonicalFunctionIR.assignments`).

У пары `(301, 302)` рёбер **между собой** нет — две функции в двух файлах не импортируют и не вызывают друг друга, поэтому общее у них не через отношение, а в самих записях (тело, ключи `uu:ast:call:Math.pow`). Читает рёбра фильтр стадии 3 `shared-usages` — по отношению `import`: нет ли у пары общего импортированного модуля, который объяснил бы сходство (единый документ §4.3, «Кто читает»).

---

### Стадия 3. filter — унарные и парные фильтры пары

Стадия `filter` спрашивает индекс, не читая записей: маски отбирают пару, затем её проверяют фильтры — только в памяти, на время `runSaga`.

#### 3.1. Унарные и парные фильтры

До матчеров пару проверяют фильтры — только в памяти, на время `runSaga`:

| Фильтр | Что проверяет | (301, 302) |
| :--- | :--- | :--- |
| `no-structure` | у обеих записей есть структура (`structure.present`) | проходит |
| `anonymous` | обе функции именованы | проходит |
| `usages` | ни одна не является использованием другой | проходит |
| `known-duplicates` | пара не объявлена известной | проходит |
| `shared-usages` | нет общего импортированного поддерева, которое объяснило бы сходство | проходит |
| `owner-part` | 302 — не часть 301 | проходит |

---

### Стадия 4. matcher — четыре категории, match пары

**Кэш.** Читает: `record_blobs` (слой L1) — обе записи, распакованные через `readBlob`. Пишет: `match_cache` в `index.sqlite` (слой L3) — match пары, чтобы при смене весов не считать заново.

Каждый матчер сравнивает одно представление и возвращает match — без весов и порога. Вес и порог — дело `evidence` (стадия 5).

#### 4.1. `signature.ts`

Сигнатура — одно наблюдение на элемент: имя, тип каждого параметра, тип возврата.

| Правило | A | B | `a` (строка:кол–кол) | `b` | state | evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `declaredName` | `calcScore` | `calcScore` | 71:9–18 | 88:9–18 | match | 1.0 |
| `paramType` ×4 | `number` | `number` | 71:25–31, 41–47, 56–62, 73–79 | 88: то же | match ×4 | 1.0 |
| `returnType` | `number` | `number` | 71:82–88 | 88:82–88 | match | 1.0 |

`signature` — категория, которая **не видит**, как написано тело.

#### 4.2. `structure.ts`

Считает мультимножества видов **нормальной формы** — одно наблюдение на элемент. Два шага: сначала близкие пары (один элемент слева против одного справа), затем остаток — по элементу.

| Вид нормальной формы | A | B | `a` (строка–строка) | `b` | Наблюдения |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BRANCH{if}` | 0 | 0 | — | — | — (все `if` обеими ветками присваивают одно имя → `SELECT`, K1/K14) |
| `BRANCH{switch}` | 0 | 0 | — | — | — (`switch`, каждая ветка которого присваивает одно имя и заканчивается `break`, — выбор значения → `SELECT`, K13) |
| `RETURN` (выходы) | 1 узел, 3 выхода | 1 узел, 3 выхода | 84–84 | 138–144 | match 1.0 ×1 (K3) |
| `VAR` | 2 (`let result`, `result = SELECT`) | 2 | 72–72; 74–82 | 89–89; 91–136 | match 1.0 ×2 |

Итого 3 наблюдений (raw 100.00 %). В исходнике A и B расходятся сильно (`if` 3/7, тернарник 7/0, `switch` 0/1, `let` 1/4), но нормальная форму (единый документ §2.5, K1–K3, K13, K14) снимает всё: обе записи дают **одну и ту же нормальную форму** — `SELECT` ×10, один `RETURN` с тремя выходами. Что расходится, остаётся только в слое 1 (записи) — его читают правила FA, а не сравнение пар.

**Близость — evidence, а не ноль.** Сравниваются виды нормальной формы (`BRANCH{if}`, `BRANCH{switch}`, `LOOP{while}`, `LOOP{for}`, …): совпавший вид — `match`, evidence 1.0; близкие виды — `match` с evidence < 1, значение **своё у каждой пары** и лежит в таблице близости нормализации (`@md-code/utils/normalize/ast/` — правила TypeScript): `BRANCH{if}` ↔ `BRANCH{switch}` — **0.8**; `LOOP{while}` ↔ `LOOP{for}` — **0.5**; разные семейства (`BRANCH` против `LOOP`) — `mismatch`, 0. Состояния «partial» нет: близость — это `match` с evidence < 1. Близкая пара образует своё наблюдение `match` с evidence < 1 и правилом `<вид слева>~<вид справа>` (напр. `BRANCH{if}~BRANCH{switch}`): счётчики обоих видов уменьшаются на 1, остаток считается как обычно (вид без пары — `mismatch`). Матчер читает значение из таблицы и не держит своей; `evidence` таблиц не знает — значение приходит к нему готовым и весом правила (`ruleWeights`) и входит в `raw` как взвешенная доля (§5.0).

**Наблюдение — на элемент, а не на правило.** Одно сопоставление элемента пары — одно наблюдение: 4 совпавших `BRANCH{if}` — четыре `match`-наблюдения; 30 близких пар `BRANCH{if}~BRANCH{switch}` — 30 наблюдений `match` с evidence 0.8. `rule` — только ключ веса и группы затухания; он ничего не суммирует и не усредняет. `evidence` не судит, близкая пара или нет: `state` и `x` приносит матчер. Арифметика одна на все оценённые наблюдения: каждое (`match` или `mismatch`) приносит свою `evidenceWeight` в `mass` — `volume = mass / (mass + m)` растёт к 100 % (30 наблюдений при `m = 10` — `volume = 30 / (30 + 10) = 75 %`); в `raw% = 100·Σ(scoreWeight·x)/ΣscoreWeight` входит его готовый `x` (`match` 1.0, близость 0.8, `mismatch` 0). `unavailable` входит в `n`, но не в `k` — штрафует `validity`; `notApplicable` не входит никуда; малая `mass` — `volume`.

#### 4.3. `ast.ts`

Считает именованные листья — вызовы, операторы, литералы, идентификаторы — по одному наблюдению на элемент: каждое значение обоих мультимножеств даёт `min(a, b)` наблюдений `match` (evidence 1.0) и `|a − b|` наблюдений `mismatch` (0). Одного усреднённого наблюдения на правило нет.

| Правило | Что сравнивает | A против B после нормальной формы | `a` (первое) | `b` (первое) | Наблюдения |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `callTargetName` | имена вызовов | `pow`, `sqrt`, `abs`, `round` — то же | 72:31–39 (`Math.pow`) | 89:31–39 | match ×5 |
| `operator` | операторы | то же после `x + (-y)` → `x - y`; лишний `=` в `default` у B | 74:13–14 (`>`) | 92:16–17 | match ×37; mismatch ×1 |
| `literalValue` | литералы | то же; `true` — субъект `switch (true)` у B | 74:15–18 (`100`) | 92:18–21 | match ×27; mismatch ×1 |
| `identifierShape` | имена переменных | то же; одна времянка B лишняя | 72:6–12 (`result`) | 89:6–12 | match ×30; mismatch ×1 |

В `a` / `b` — место **первого** элемента правила; у каждого повторения своё место, все они — в JSON ниже (4.5).

Единственное расхождение в исходнике — `-` (2 против 3): A пишет `result + (-penalty * 0.3)`, B — `result - penalty * 0.3`. Это одно и то же; алгебраическая нормализация (`x + (-y)` → `x - y`, единый документ §2.5) уравнивает их.

#### 4.4. `control-flow.ts`

Считает последовательности шагов нормальной формы. `stepKind` — выравнивание двух цепочек (LCS): каждая выровненная пара шагов — одно наблюдение `match` (evidence 1.0), каждый шаг без пары — одно наблюдение `mismatch` (0). `varKeyword` — по элементу: `min(a, b)` совпадений и `|a − b|` лишних.

| Правило | Что сравнивает | A против B после нормальной формы | `a` (первое) | `b` (первое) | Наблюдения |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `stepKind` | последовательность видов шагов | формы одинаковы: у A и у B 6 шагов | 74–82 (`Select`) | 91–136 | match ×6; mismatch — 0 |
| `varKeyword` | ключевые слова объявления | совпадают | 72:2–5 (`let`) | 89:2–5 | match ×1 |

В исходнике шаги записаны разными словами (`if` против `cond`), и без нормальной формы LCS считает это расхождением — нормальная форма приводит обе записи к одним шагам.

#### 4.5. Все match пары

Числа `a` / `b` ниже сняты с исходника двух `calcScore` в `duplicates.md` (A — строки 71–85, B — строки 88–145); `line` — 1-based, `column` / `columnEnd` — 0-based, как у `origin` в нормальной форме. `x` и `state` — прогоном матчеров на этой паре: 114 наблюдений, 113 `match`, 1 `mismatch` (`identifierShape`: у B одна времянка лишняя).

```json
[
  { "category": "signature",    "rule": "declaredName",       "state": "match", "x": 1.0, "correlationKey": "calcScore",
    "a": { "line": 71, "column": 9,  "columnEnd": 18 }, "b": { "line": 88, "column": 9,  "columnEnd": 18 } },
  { "category": "signature",    "rule": "paramType",          "state": "match", "x": 1.0, "correlationKey": "type:number",
    "a": { "line": 71, "column": 25, "columnEnd": 31 }, "b": { "line": 88, "column": 25, "columnEnd": 31 } },
  { "category": "signature",    "rule": "paramType",          "state": "match", "x": 1.0, "correlationKey": "type:number",
    "a": { "line": 71, "column": 41, "columnEnd": 47 }, "b": { "line": 88, "column": 41, "columnEnd": 47 } },
  { "category": "signature",    "rule": "paramType",          "state": "match", "x": 1.0, "correlationKey": "type:number",
    "a": { "line": 71, "column": 56, "columnEnd": 62 }, "b": { "line": 88, "column": 56, "columnEnd": 62 } },
  { "category": "signature",    "rule": "paramType",          "state": "match", "x": 1.0, "correlationKey": "type:number",
    "a": { "line": 71, "column": 73, "columnEnd": 79 }, "b": { "line": 88, "column": 73, "columnEnd": 79 } },
  { "category": "signature",    "rule": "returnType",         "state": "match", "x": 1.0, "correlationKey": "type:number",
    "a": { "line": 71, "column": 82, "columnEnd": 88 }, "b": { "line": 88, "column": 82, "columnEnd": 88 } },
  { "category": "structure",    "rule": "VAR",                "state": "match", "x": 1.0, "correlationKey": "VAR",
    "a": { "line": 72, "lineEnd": 72 }, "b": { "line": 89, "lineEnd": 89 } },
  { "category": "structure",    "rule": "VAR",                "state": "match", "x": 1.0, "correlationKey": "VAR",
    "a": { "line": 74, "lineEnd": 82 }, "b": { "line": 91, "lineEnd": 136 } },
  { "category": "structure",    "rule": "RETURN",             "state": "match", "x": 1.0, "correlationKey": "RETURN",
    "a": { "line": 84, "lineEnd": 84 }, "b": { "line": 138, "lineEnd": 144 } },
  { "category": "ast",          "rule": "callTargetName",     "state": "match", "x": 1.0, "correlationKey": "Math.pow",
    "a": { "line": 72, "column": 31, "columnEnd": 39 }, "b": { "line": 89, "column": 31, "columnEnd": 39 } },
  { "category": "ast",          "rule": "operator",           "state": "match", "x": 1.0, "correlationKey": ">",
    "a": { "line": 74, "column": 13, "columnEnd": 14 }, "b": { "line": 92, "column": 16, "columnEnd": 17 } },
  { "category": "ast",          "rule": "literalValue",       "state": "match", "x": 1.0, "correlationKey": "100",
    "a": { "line": 74, "column": 15, "columnEnd": 18 }, "b": { "line": 92, "column": 18, "columnEnd": 21 } },
  { "category": "ast",          "rule": "identifierShape",    "state": "match", "x": 1.0, "correlationKey": "result",
    "a": { "line": 72, "column": 6,  "columnEnd": 12 }, "b": { "line": 89, "column": 6,  "columnEnd": 12 } },
  { "category": "control-flow", "rule": "stepKind",           "state": "match", "x": 1.0, "correlationKey": "Select",
    "a": { "line": 74, "lineEnd": 82 }, "b": { "line": 91, "lineEnd": 136 } },
  { "category": "control-flow", "rule": "varKeyword",         "state": "match", "x": 1.0, "correlationKey": "let",
    "a": { "line": 72, "column": 2,  "columnEnd": 5 }, "b": { "line": 89, "column": 2,  "columnEnd": 5 } }
]
```

Каждое наблюдение: категория, правило, состояние — одно из четырёх (`match` / `mismatch` / `unavailable` / `notApplicable`), `x` — evidence, `a` / `b` — **место** элемента в записи A и в записи B (единый документ §5.0 «Место наблюдения»): `line` и, когда элемент занимает часть строки, `column`…`columnEnd`; когда элемент занимает несколько строк — `line`…`lineEnd`. Строка `RETURN` это и показывает: в A возврат написан одним тернарником на строке 84, в B — тремя `return` на строках 138–144; нормальная форма делает из них **один** узел с тремя выходами, наблюдение **одно**, и его место с каждой стороны — весь диапазон, где этот узел написан. Веса категорий и порог в match **нет** — их применяет `evidence`. Строки `ast` и `control-flow` выше — по одному представителю правила: на деле каждое повторяется по числу элементов (×5, ×35, ×27, ×30 + 1 mismatch; шаги — 6; §5.0), и **у каждого повторения своё место** — какое `pow` в A соответствует какому в B, говорит только `a` / `b`. Отчёт эти места **читает** (единый документ §5.0 «Отчёт и CLI читают место из наблюдения»): лента вкладки AST идёт из `a` / `b` своего наблюдения — своего выравнивания по словам вида и своего поиска строки в тексте в отчёте нет.

**Свежесть места.** `a` / `b` лежат внутри `match_blob` и живут столько, сколько живёт матч пары (единый документ §3.2 «Свежесть места»):

| Что изменилось | Что происходит |
| :--- | :--- |
| Исходник — строки уехали | каждый узел формы несёт `origin`, поэтому `form_hash` другой → пара идёт в матч заново → новые `a` / `b`. `match_cache` сверяет `form_hash_a` / `form_hash_b` |
| Веса, порог | тот же блоб, те же места |
| Сама форма наблюдения | `matchVersion + 1` во всех четырёх продуктах → старый блоб без места не читается; `decodeMatchBlob` отклоняет `match` / `mismatch` без места |

> **Числа в стадиях 1–4 — после нормальной формы.** В исходнике двух `calcScore` из `duplicates.md` записи расходятся: `if` 3/7, тернарник 7/0, `switch` 0/1, `let` 1/4. Их можно проверить глазами по коду в начале файла; нормальная форма (единый документ §2.5) снимает расхождение записи, оставляя близость `switch` ↔ цепочки `if`. Баллы движка эталоном не являются: движок сравнивает запись, а не смысл.

---

### Стадия 5. decision-maker — `evidence`: из match — балл

Стадия `decision-maker` берёт match и применяет политику: `@md-code/utils/evidence` считает балл пары, Union-Find собирает клоны в группы. При смене только весов (`L4_POLICY_ONLY`) пересчёт идёт по `match_cache` — без вызова TS и матчеров.

**Кэш.** Читает: `match_cache` (слой L3). Пишет: `verdicts_cache` (слой L4) в `index.sqlite`.

#### 5.1. Взвешенная сумма по категориям

Параметры UU (то, что хешируется в `l4Policy`): `signature` 0.2, `structure` 0.3, `ast` 0.3, `control-flow` 0.2; `ConfidenceConf = { alpha: 2, beta: 1, m: 2.0, penaltyExponent: 1.0, decay: 0.5 }`; `threshold = 0.41` (эти же параметры ConfidenceConf зафиксированы для всех трёх примеров §5 единого документа).

**Что говорит исходник — до всякого движка.** По коду (AST-разбор `calcScore` A и B): сигнатура, вызовы, **все литералы** — идентичны; операторы — тоже, кроме `-` (2 против 3, а `x + (-y)` и `x - y` — одно и то же). Расходится **только запись** ветвления (`if` 3/7, тернарник 7/0, `switch` 0/1) и число временных переменных (`let` 1/4). Это дубликат, отличающийся только формой записи.

**Что даёт движок.** По match из стадии 4 он выдаёт `Duplicate` — **69.54 %** при пороге 0.41 (§5, «Пример 2 (UU)»). Нормальная форма (единый документ §2.5) сравнивает поведение, и формы A и B **совпадают**: тернарник в `return` и `if / else`-с-`return` — один `RETURN` с тремя выходами (K3); все `if`-с-присваиванием и `switch`-с-присваиванием — `SELECT` (K1, K13, K14); времянки подставлены; `break;` в конце ветки — не шаг. Единственное несовпадение на 114 наблюдений — одна времянка.

| Категория | Что сравнивает | A против B по исходнику | После нормализации |
| :--- | :--- | :--- | :--- |
| `signature` | имя, типы параметров, возврат | идентичны | match |
| `ast` | вызовы, операторы, литералы | идентичны, кроме `-` (`+ (-y)` ≡ `- y`) | match |
| `structure` | виды узлов | расходится **только** записью ветвления и `let` | одна форма: `RETURN` — match, `VAR` — match ×2, `BRANCH` — 0 |
| `control-flow` | последовательность шагов | то же тело, другими словами | match ×6 — каждый шаг находит пару |
| **ИТОГО** | | **дубликат** | **`Duplicate`** |

**Проценты по категориям (после нормальной формы; как считается процент — единый документ §5.0):** `raw% = 100 · Σ(scoreWeight · x) / Σ scoreWeight`; `mass` — сумма `evidenceWeight · decay^j` по группам `rule + correlationKey`; `validity% = 100 · (alpha + k) / (alpha + beta + n)`; `volume% = 100 · mass / (mass + m)`; `conf% = validity% · volume% / 100`; `score_cat% = raw% · conf% / 100`; `вклад = вес · score_cat`.

| Категория | Наблюдения после нормальной формы, x | raw % | mass | n / k | validity % | volume % | conf % | score_cat % | вес | вклад, п.п. |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **signature** | `declaredName` match ×1; `paramType` match ×4 (тип `number`, одна группа → затухание 100 → 50 → 25 → 12.5); `returnType` match ×1 | 100.00 | 3.875 | 6 / 6 | 88.89 | 65.96 | 58.63 | 58.63 | 0.20 | **11.73** |
| **structure** | `RETURN` match ×1 (один узел, выходов 3 и 3 — K3); `VAR` match ×2 (`let result` и `result = SELECT` — одна форма, K13/K14) | 100.00 | 3.000 | 3 / 3 | 83.33 | 60.00 | 50.00 | 50.00 | 0.30 | **15.00** |
| **ast** | `callTargetName` match ×5; `operator` match ×35; `literalValue` match ×27; `identifierShape` match ×30 + 0 ×1 (одна времянка B) | 98.98 | 98.000 | 98 / 98 | 99.01 | 98.00 | 97.03 | 96.04 | 0.30 | **28.81** |
| **control-flow** | `stepKind` match ×6; `varKeyword` match ×1 — формы одинаковы, каждый шаг находит пару | 100.00 | 7.000 | 7 / 7 | 90.00 | 77.78 | 70.00 | 70.00 | 0.20 | **14.00** |
| **ИТОГО** | **114 наблюдений** | — | **111.875** | **114 / 114** | 99.15 | 98.24 | 97.40 | — | — | **69.54 % (≥ 41 → Duplicate)** |

**Измерено прогоном** (`decision-smoke`, `SCORING_VERSION = 3`): **0.695376** → `Duplicate`. A и B дают **одну и ту же нормальную форму** — `VarDecl` ×1, `Assign` ×1 (`result = SELECT`), `SELECT` ×10, `RETURN` с тремя выходами, `BRANCH` — 0 (K1, K3, K13, K14). Из 114 наблюдений несовпадает **одно** — `identifierShape`: одна времянка B не подставляется. Всё, что расходится в исходнике (`if` 3/7, тернарник 7/0, `switch` 0/1, `let` 1/4), снимается нормальной формой; по записи (слой 1) A и B разные — это видят только правила FA.

**Почему это дубликат.** Функции делают одно и то же; расходится только запись: `if` против `switch(true)`, тернарник против `if / else` с промежуточной переменной, `let` 1 против 4. Нормальная форма сводит запись к одному виду (§4.2), близкие виды — `match` с evidence < 1 (значение — из таблицы близости нормализации, §4.2), наблюдений — по одному на элемент.

**Как должно быть.** Канонизация — две ступени (единый документ §2.5), тот же формат таблицы: запись A, запись B, ступень, во что превращается каждая, evidence.

| # | Запись A | Запись B | Ступень | A → | B → | evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| U1 | `x = c ? a : b;` | `if (c) { x = a; } else { x = b; }` | **E** | `SELECT` | `SELECT` | 1.0 |
| U2 | `return c ? a : b;` | `if (c) { return a; } else { return b; }` | **E** | `RETURN` ×2 (выходы) + `SELECT` ×1 | `RETURN` ×2 + `SELECT` ×1 | 1.0 |
| U3 | `<b>x</b>` | `<strong>x</strong>` | **E** | `strong` | `strong` | 1.0 |
| U4 | цепочка `if / else if` | `switch (true) { case … }` | **C** | `BRANCH{if}` | `BRANCH{switch}` | **0.8** |
| U5 | `<article>` | `<div>` | **C** | `article` | `div` | **0.7** |
| U6 | `<h2>` | `<div>` | **C** | `h2` | `div` | **0.2** |

`switch` ≠ `if`: у `switch` есть fallthrough, `break` и своя область видимости кейса — поэтому U4 близость (0.8), а не эквивалентность; `strong` ≡ `b` (U3) — эквивалентность; `<section>` и `<div>` — не близки: в таблице близости разметки записи для `section` нет.

A и B совпадают не потому, что `switch` притворился `if`, а потому, что тернарники и `if`-с-присваиванием совпали точно (ступень 1), а `switch` против цепочки — близко (ступень 2, evidence 0.8 из таблицы `utils/normalize/ast/kind-closeness.ts`). Для этого запись приводится к **общей нормальной форме** (`ts-canonical-ir.ts` из `@md-code/utils/normalize/ast` — одна для UU и FA, без префикса). Ступень эквивалентности — три правила: условное присваивание → `SELECT` (K1); условный возврат — тернарник есть `if` + `return`, у `return` с выбором выходов столько, сколько листьев (K2, K3); одноразовая переменная подставляется, `x + (-y)` → `x - y`. `break;` в конце ветки `switch` — синтаксис, не шаг. Сколько слов `return` **написано** — знает не нормальная форма, а слой 1; его читает только правило FA (единый документ, «Пример 5 (FA)»). `kind` при этом остаётся оригиналом — его читают правила FA (единый документ §2.5).

#### 5.2. Union-Find

Вердикт — `Duplicate`, и `@md-code/utils/algos/union-find` объединяет 301 и 302 в один кластер, как `301, 302, 303` в `InvertedCSR.md`. Группа — это группировка вердикта, отдельного сообщения не даёт.

**Что из этого следует.** Нормальная форма функции — **одна на UU и FA**, без префикса: `ts-canonical-ir.ts` из `@md-code/utils/normalize/ast` (единый документ §2.5). Тернарник и `if`-с-присваиванием в ней неразличимы; `switch` и цепочка `if` — разные узлы одного семейства. UU берёт из неё мультимножества, FA — поля для YAML-запросов; `kind` остаётся оригиналом.

---

### Стадия 6. report — вердикт и куда он уходит

Плагин возвращает вердикты как `SagaOutput` — по вердикту на сообщение ESLint и HTML-страницу; в базу отчёт не пишется.

**Кэш.** Читает: `verdicts_cache` (слой L4). Пишет: **ничего** — отчёт в базу не пишется.

`runSaga` возвращает вердикты плагину как `SagaOutput` (`verdictsDelta`, `diagnostics`, `htmlPayload` — §1.4). Дальше плагин делает две вещи, и обе — его работа:

1. **`context.report()`** — по вердикту на сообщение ESLint: «A repeats B — confidence … that these are the same shape». Вердикт `Duplicate` даёт сообщение.
2. **HTML-страница** (`htmlPayload` → `report/html`) — та же выборка для просмотра, пишется атомарно.

Итого путь вердикта: `records + index → filter → matcher → evidence → verdicts_cache → ESLint / HTML`.

---

## Те же два файла через FA — второй проход

Те же `calcScore` A/B дважды — через UU и через FA: тот же механизм, те же шесть стадий; разное — только то, что тап FA положил в `stream1Form`, и запросы YAML.

**Кэш.** Читает: запись FA из `record_blobs` (слой L1) — тап FA спроецировал её из **той же** общей нормальной формы `calcScore` (кодек вызван один раз на файл, §1.2), рядом с записью UU. Пишет: **ничего** — verdict FA живёт один прогон.

### Общая структура: что одно, что слот продукта

| Стадия | Механизм — одно | Кто делает | FA кладёт в слот |
| :--- | :--- | :--- | :--- |
| 1. normalize | один парсинг; кодек один раз на файл → `NormalizedFile` (форма кусков + общие отношения); каждый тап проецирует своё → `records`, `record_blobs`; отношения → общая `edges` | плагин ведёт (IndexRunner), продукт даёт тап | запись файла и запись каждого куска — как написано |
| 2. index | `postings` → `PostingCSR`, `edges` → `EdgeCSR` | плагин | ключи `fa:infer:<путь>=<значение>` из YAML |
| 3. filter | маски BitSet по индексу; то, что требует другого файла, — по записи | `matches()` | `where` правил и `entities[].infer` |
| 4. matcher | читает Поток 1 только для отобранного | `matches()` | остаточная часть `rules[].infer` |
| 5. decision-maker | применяется политика | продукт в `runSaga` | `dedupeBy`, severity, группировка |
| 6. report | `SagaOutput` → `context.report()` + HTML | плагин | текст сообщения из YAML `report` |

Запросы исполняет **единственная** функция `matches()` (`packages/follow-architecture/matcher/`) — та же, что для всех `where` / `infer` / `when` (единый документ §4.0). Индекс стоит перед ней: `equals`, `in`, `isNull` отвечаются маской, остаток — той же функцией по записи.

### Стадия 1. normalize — что функция написала → запись FA (Поток 1)

**Кэш.** Читает: `files` (слой L0). Пишет: `record_blobs` в `index.sqlite` (слой L1) — по одной строке на запись: проекция **той же** нормальной формы `calcScore`, взятая под вопросы YAML, сжатая `msgpackr` + `zstd`.

Обе записи — проекции одной и той же нормальной формы `calcScore`: кодек вызван один раз на файл, и тап FA, как и тап UU, берёт из готового. В `stream1Form` — запись куска `calcScore` с теми полями, которые уже собирает тап FA `packages/follow-architecture/normalize/tap.ts` из оригинального дерева (слой 1).

```json
{
  "localKey": "calcScore",
  "parentLocalKey": null,
  "kindCode": 262,
  "name": "calcScore",
  "lineStart": 1,
  "lineEnd": 15,
  "sizeMetric": 15,
  "formHash": "0x…",
  "stream1Form": {
    "kind": {
      "own":  { "is": "FunctionDeclaration", "name": "calcScore", "line": 1 },
      "parent": { "is": "SourceFile", "name": "calcScore.ts" },
      "ancestors": [ { "is": "SourceFile", "name": "calcScore.ts" } ],
      "descendants": [
        { "is": "Identifier",      "name": "calcScore", "line": 1, "depth": 2 },
        { "is": "IfStatement",     "line": 4,  "depth": 3 },
        { "is": "BinaryExpression", "line": 4, "depth": 6 },
        { "is": "ConditionalExpression", "line": 5, "depth": 7 },
        { "is": "VariableDeclaration", "name": "result", "line": 2, "depth": 3 },
        { "is": "CallExpression",  "line": 2, "depth": 6 }
      ],
      "chain": [ { "name": "calcScore" }, { "name": "Math.sqrt" }, { "name": "Math.abs" } ]
    },
    "calls":   [ { "name": "Math.pow", "origin": "member" }, { "name": "Math.sqrt" }, { "name": "Math.abs" }, { "name": "Math.round" } ],
    "returns": [ { "line": 14 } ],
    "branches": [ { "kind": "if", "line": 4 }, { "kind": "cond", "line": 5 } ],
    "assignments": [ { "name": "result", "line": 2 } ],
    "mutable": false,
    "exported": false,
    "location": { "fileName": "calcScore", "node": "packages", "piece": null }
  },
  "stream2Postings": [
    { "keyString": "fa:infer:kind.own=FunctionDeclaration", "keyHash": "0x…", "count": 1 },
    { "keyString": "fa:infer:kind.parent=SourceFile",       "keyHash": "0x…", "count": 1 },
    { "keyString": "fa:infer:location.piece=null",          "keyHash": "0x…", "count": 1 }
  ]
}
```

Запись B (`calcScoreSwitch.ts`) — тот же тип; в `kind.descendants` вместо `ConditionalExpression` стоят `SwitchStatement`, `CaseClause`, `IfStatement`. `JSDoc` нет ни в A, ни в B.

**Чего в записи FA нет из того, что есть в записи UU.** Ничего лишнего: UU пишет мультимножества (`signature`, `unigrams`, `leaves`, `calls`, `steps`), FA — `kind`, `calls`, `returns`, `branches`, `location`. Это две записи одного `SourceFile` под разными `namespace_id`. Правилу `jsdoc-required` нужен `kind.descendants` — его несёт только запись FA.

### Стадия 2. index — ключи и индекс FA (Поток 2)

**Кэш.** Читает: `index.csr.bin` (слой L2). Пишет: ключи записи в `postings`, снимок пересобирается.

Ключи — `fa:infer:<путь>=<значение>`, собранные компилятором из **всего** YAML; каждый показан со своим источником:

| Строка-ключ | Откуда в YAML | 301 (A) | 302 (B) |
| :--- | :--- | :--- | :--- |
| `fa:infer:kind.own=FunctionDeclaration` | `pureFunction`, `jsdoc-required` | 1 | 1 |
| `fa:infer:kind.parent=SourceFile` | — | 1 | 1 |
| `fa:infer:location.piece=null` | `jsdoc-required` | 1 | 1 |
| `fa:infer:kind.descendants.any.is=JSDoc` | `jsdoc-required`, `proper-documentation` | — | — |
| `fa:infer:kind.chain.length>3` | `no-props-drilling` (`length: { gt: 3 }` → ключ `length>0`) | — | — |
| `fa:infer:framework.component=true` | `atom`, `molecule` | — | — |

В `PostingCSR` лежит `blake2b64` от строки ключа. Здесь ключи показаны строками; числа не выдумываются.

`FunctionDeclaration` в ключе — имя из словаря `ts.SyntaxKind`, взятое из YAML как строка. Полный путь: YAML называет имя → компилятор делает ключ `fa:infer:kind.<путь>.is=<имя>` → маска отвечает по записи. Ни одного имени вида в коде нет; новый запрос с новым именем — новый ключ без правки кода. Подробно — `fa-workflow.md`, стадия 1, «Откуда берутся имена видов».

```javascript
// PostingCSR в RAM: порядок строк — как в таблице выше
offsets   = [0, 2, 4, 6]                 // 3 ключа с записями → 4 границы
recordIds = [301, 302,  301, 302,  301, 302]
counts    = [  1,   1,    1,   1,    1,   1]
```

Ключ `kind.own=FunctionDeclaration` лежит между `offsets[0] = 0` и `offsets[1] = 2`. Ключей `…=JSDoc`, `…length>3`, `…component=true` в индексе нет — ни одна запись на них не отвечает. Отношений (`EdgeCSR`) **между** 301 и 302 нет: функции не импортируют и не вызывают друг друга. Исходящие `call` к `Math.*` у обеих записей есть — они лежат в общей `edges`, а не в записи: в `EmittedRecord` отношений нет (§1.2), их считает кодек и пишет IndexRunner без `namespace_id` (пример — в 2.5).

### Стадия 3. filter — `where` и классификация масками

**Кэш.** Читает: `PostingCSR` (слой L2) и запись FA (слой L1). Пишет: **ничего**.

Классификация — исполнение `entities[].infer` по порядку YAML; первый match побеждает. Для `calcScore`:

| Сущность по порядку | Запрос | Ответ по записи 301 |
| :--- | :--- | :--- |
| `barrel`, `test`, `entry`, `themeProvider`, `section` | `framework.*`, `location.*` | нет — не компонент |
| `molecule` | `framework.component = true` **и** `links.any.module` задан | нет |
| `atom` | `framework.component = true` **и** нет `links` | нет |
| `pureFunction` | `kind.own ∈ [FunctionDeclaration, MethodDeclaration, ArrowFunction, FunctionExpression]` **и** `framework.component ≠ true` | **да** |

Обе записи — `pureFunction`. Ключ `fa:entity:pureFunction` → 301, 302 добавляется в индекс **после** классификации.

`where` правил — запросы того же языка, та же `matches()`:

| Правило | `where` | 301 | 302 |
| :--- | :--- | :--- | :--- |
| `jsdoc-required` | `[{ node: packages }]` | пройден | пройден |
| `no-props-drilling` | `[{ entity: atom }, { entity: molecule }]` | **не пройден** (`pureFunction`) | **не пройден** |

### Стадия 4. matcher — `rules[].infer`

**Кэш.** Читает: `PostingCSR` (маски) и запись FA — только отобранные. Пишет: **ничего**.

`jsdoc-required` — `and` из трёх условий; первые два отвечаются маской, третье — `not` над маской:

```text
маска kind.own ∈ [FunctionDeclaration, MethodDeclaration]  =  [1,1]   (301, 302)
маска location.piece = null                                 =  [1,1]
маска kind.descendants.any.is = JSDoc                       =  [0,0]
                                                        AND NOT
итог                                                        =  [1,1]   → читать запись 301 и 302
```

Остаточной части нет — весь запрос отвечён индексом. Match: обе записи.

**Во что превращается JSDoc.** Над `calcScore` появляется `/** … */`:

| Что меняется | Было | Стало |
| :--- | :--- | :--- |
| запись FA, `kind.descendants` | `JSDoc` нет | добавлен `{ "is": "JSDoc", "line": 1, "depth": 3 }` |
| Поток 2 | ключа `…=JSDoc` не было | `fa:infer:kind.descendants.any.is=JSDoc` → 301 |
| `formHash` записи | хеш записи без JSDoc | другой — запись изменилась |
| маска `… = JSDoc` | `[0,0]` | `[1,0]` → `NOT` снимает 301 |
| match по `jsdoc-required` | 301, 302 | только 302 |

JSDoc не «проверяется» отдельно — он становится узлом-потомком, ключом индекса и сменой `formHash`.

`no-props-drilling` — `where` не пройден, до `infer` не дошло. Что спросил бы `infer`: `kind.chain` — путь вглубь от куска, вызовы **и** рендеры, снаружу внутрь (считает тап FA, `normalize/tap.ts`). Для 301: `[calcScore, Math.sqrt, Math.abs]`, `length = 3`; условие `length > 3` ложно — и по предикату правило тоже молчит.

### Стадия 5. decision-maker — политика

**Кэш.** Читает: match из памяти (стадия 4). Пишет: **ничего** — у FA нет `verdicts_cache`.

`evidence`, порог и Union-Find не вызываются. `dedupeBy` по `{what}` — по verdict на запись; severity — из YAML `report`.

```json
[
  { "rule": "jsdoc-required", "what": "calcScore", "file": "packages/utils/score/calcScore.ts",       "severity": "error" },
  { "rule": "jsdoc-required", "what": "calcScore", "file": "packages/utils/score/calcScoreSwitch.ts", "severity": "error" }
]
```

По одному verdict на match — та же форма, что в `fa-workflow.md` (5.3): правило, что оно судит, файл, серьёзность. В `DiagnosticReportItem` они уходят как `fileKey` из `file`, `line`/`column` из записи (оба файла — `1:10`: имя `calcScore` на первой строке), `data` — `{ what: calcScore }`.

### Стадия 6. report — выход

**Кэш.** Читает: verdict из памяти (стадия 5). Пишет: **ничего**.

`runSaga` возвращает verdict как `SagaOutput.diagnostics`. Плагин делает два сообщения `context.report()` и HTML-страницу (`htmlPayload` → `report/html`).

```text
✖ jsdoc-required: calcScore carries no doc comment.
  packages/utils/score/calcScore.ts:1:10
  How to fix: Add a `/** … */` block above it that names its parameters and its return value.
```

---

### Сводная таблица: одна функция, два продукта

| | UU | FA |
| :--- | :--- | :--- |
| Вопрос | «похожи ли эти два файла?» | «нарушает ли **этот** файл правило?» |
| Читает | запись UU: `signature`, `steps`, `unigrams`, `leaves`, `calls` | запись FA: `kind`, `calls`, `returns`, `branches`, `location` |
| Сравнивает | пару (301, 302) | каждый файл сам с собой |
| Считает | `evidence` — взвешенная сумма по категориям; движок сравнивает запись | запросы YAML через `matches()` |
| Результат | `Duplicate` | `jsdoc-required` — два match; `no-props-drilling` — нет match |
| Кэш результата | `verdicts_cache` (слой L4) | только память, один прогон |
