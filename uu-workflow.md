# UU: `calcScore` в двух записях — от исходника до вердикта

Разберём сквозной прогон **utils-uniqueness (UU)** на двух функциях из `duplicates.md`: одной и той же логике, написанной двумя способами. Что попадает в запись, что теряется, как пара отбирается, чем матчеры считают разницу и как `evidence` превращает её в вердикт.

В отличие от FA, UU **сравнивает пару** и считает сходство: у него есть `evidence`, порог `threshold` и Union-Find. FA судит один файл по правилу; UU судит **два файла друг против друга**.

Имена полей — из `architecture.yaml` и из нормализатора UU. Чисел-хешей здесь нет.

Разбор идёт по шести стадиям единого каркаса (документ, строка 5): `normalize → index → filter → matcher → decision-maker → report`. Каждая стадия открывается строкой **Кэш** — что она читает из кэша и что в него пишет.

#### Где что лежит: кэши, слои, три места

Всё, что появляется в разборе, лежит в **одном кэше** — директории `node_modules/.cache/md-code/` с двумя файлами, `index.sqlite` и `index.csr.bin` (документ §2.1), — кроме того, что живёт один прогон в памяти. Кэш делится на **слои L0–L4** (документ §3.1): файловый слой плагина и четыре продуктовых слоя — нормализация, индекс, фильтр и матчер, политика.

| Место | Кэш / слой | Что это физически | Что там лежит | Кто пишет | Кто читает |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Поток 1** — записи | кэш `index.sqlite`, слой **L1** (нормализация) | таблица `record_blobs`; каждая запись — блоб `msgpackr` + `zstd` | **проекции одной нормальной формы** — по одной на продукт под своим `namespace_id`: у UU — мультимножества тела функции | кодек считает форму один раз на запись; тап UU берёт из неё свою проекцию; один проход на батч | матчеры (`runSaga`), через `readBlob(recordId)`; читается по одной, целиком в память не грузится |
| **Поток 2** — индекс | кэш `index.csr.bin`, слой **L2** (индекс) | `PostingCSR`: TypedArray в памяти, снятый с диска | только **ключи → номера записей** | тап эмитит ключи; плагин собирает CSR | отбор пар (маски BitSet) |
| **Поток 2** — связи | кэш `index.csr.bin`, слой **L2** | `EdgeCSR`: тот же снимок | **рёбра** между файлами | плагин | фильтры (`owner-part`, `shared-usages`) |
| **Кэш файлов** | слой **L0** (файловый, плагина) | таблица `files` в `index.sqlite` | `content_hash`, `exported_api_hash`, `mtime_ms`, `size_bytes` | плагин (`rule/session.ts`) | тёплый прогон |
| **Кэш match** | слой **L3** (фильтр и матчер) | `match_cache` в `index.sqlite` | match каждой пары — **у UU есть** | `runSaga` UU | Decision Maker; при смене весов переиспользуется |
| **Кэш вердиктов** | слой **L4** (политика) | `verdicts_cache` в `index.sqlite` | балл и вердикт пары — **у UU есть** | `runSaga` UU | тёплый прогон при `CACHE_HIT` |
| **Только память** | не кэш: один прогон | объекты на время `runSaga` | маски BitSet отбора пары | `runSaga` UU | → `SagaOutput` |

У UU **есть** `match_cache` и `verdicts_cache`: он считает по паре, и это дорого — не считать заново.

**Цель и сегодня — не одно и то же.** Шесть стадий, `runSaga`, `SagaOutput`, `record_blobs`, `match_cache` и `verdicts_cache` — целевой контракт единого документа (§1.4); разбор ниже — эта цель, применённая к паре `calcScore`. Движок UU сегодня работает иначе: он сравнивает запись, а не смысл, и эту пару не видит — где расходится, написано прямо в стадиях 4–5.

На каждом шаге ниже первая строка — **Кэш**: что этот шаг читает из кэша и что в него пишет.

#### Структуры хранения

Те же, что в едином документе (§2.1): одиннадцать таблиц в `index.sqlite` и два TypedArray-представления в `index.csr.bin`. Других структур нет. Здесь — какие из них трогает UU и что в них лежит для пары `calcScore` A (запись 301) и B (запись 302).

**`index.sqlite` — таблицы:**

| # | Таблица | Ключ | Что лежит для UU | 301 | 302 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2 | `namespaces` | `namespace_id` | продукт `uu` | 1 строка | |
| 3 | `layer_versions` | `namespace_id` | хеши L1–L4 UU | 1 строка | |
| 4 | `files` | `file_id` | хеши файлов | `calcScore.ts` | `calcScoreSwitch.ts` |
| 5 | `records` | `record_id` | описатель записи | строка 301: `local_key = calcScore`, `kind_code = 262`, `kind.own.is = FunctionDeclaration` — имя вида строкой из словаря, код — тот же словарь числом | строка 302 |
| 6 | `record_blobs` | `record_id` | тело записи: `signature`, `unigrams`, `leaves`, `calls`, `steps` | блоб 301 | блоб 302 |
| 7 | `posting_dict` | `feature_id` | ключи `uu:*` | по одному `feature_id` на ключ | |
| 8 | `postings` | `namespace_id`, `feature_id`, `record_id` | ключ → запись → кратность | `uu:cf:step:if` → 301, count 3 | `uu:cf:step:if` → 302, count 7 |
| 9 | `edges` | `namespace_id`, `src_*`, `dst_*`, `target_symbol`, `edge_kind` | рёбра | **нет** — функции никуда не импортируются | **нет** |
| 10 | `match_cache` | `namespace_id`, `l3_match_hash`, `record_a`, `record_b` | match пары | одна строка: `(1, h_L3, 301, 302)` | |
| 11 | `verdicts_cache` | `namespace_id`, `l4_policy_hash`, `record_a`, `record_b` | verdict пары | одна строка: `(1, h_L4, 301, 302)`, `score`, `tier` | |

Таблицы 1 (`run_meta`) UU не трогает — это метки прогона.

**`index.csr.bin` — TypedArray (снимок таблиц 7–9):**

| Представление | Поле | Тип | Длина | Для UU |
| :--- | :--- | :--- | :--- | :--- |
| `PostingCsrView` | `keyHashes` | `BigUint64Array` | `featureCount` | `blake2b64` каждой строки `uu:*` |
| | `offsets` | `Uint32Array` | `featureCount + 1` | границы среза; на двух записях — `[0, 2, 4, …]` |
| | `recordIds` | `Uint32Array` | `postingCount` | `[301, 302, 301, 302, …]` |
| | `counts` | `Uint16Array` | `postingCount` | `[1, 1, 3, 7, …]` — кратность ключа в записи |
| | `dfRanks` | `Uint32Array` | `featureCount` | ранг редкости ключа |
| | `stopFlags` | `Uint8Array` | `featureCount` | 1 = ключ слишком частый, чтобы различать |
| `EdgeCsrView` | `fwdOffsets`, `dstNodeIds`, `edgeMeta`, `labelIds`, `revOffsets`, `revSrcIds`, `revEdgeIdx` | `Uint32Array` | `nodeCount + 1`, `edgeCount` | **пусто** — рёбер нет |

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

Один проход `ts-morph` по файлу, дальше — три приёма (единый документ §2.6):

1. **Слой 1 — как написано.** Нормализатор находит **каждую** функцию (вид узла — из `ts.SyntaxKind`) и читает её тело как написано: имена, виды узлов, текст.
2. **Слой 2 — нормальная форма.** Тело функции приводит к виду **один раз на запись** stateless-кодек `ts-canonical-ir.ts` — общий для UU и FA (единый документ §2.5): тернарник и `if`-с-присваиванием дают один узел, одноразовая переменная подставляется, `x + (-y)` становится `x - y`. Каждый узел формы несёт `origin` — ссылку на строку оригинала. Так должно быть; движок сегодня делает иначе — это дефект 1.4.
3. **Слой 3 — проекция UU.** Из формы берутся четыре представления — по одному на матчер: `signature`, `structure`, `ast`, `control-flow`. Запись — **не дерево**: дерево, текст файла и места объявлений в неё не входят, остаются только мультимножества.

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

#### 1.2. Единый тип записи — `EmittedRecord`

Сказано в едином документе, §1.4 (`packages/eslint-plugin/rule/types.ts`): **один тип для всех четырёх продуктов**. Тап каждого продукта — `NormalizerTap` — возвращает из одного прохода массив таких записей:

```typescript
export interface NormalizerTap<TConfig> {
  readonly namespace: string;
  readonly needsTypeChecker: boolean;
  readonly extract: (
    fileKey: string,
    sourceFile: SourceFile,
    checker: TypeChecker | null,
    config: TConfig,
  ) => readonly EmittedRecord[];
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
  readonly stream2Edges: ReadonlyArray<{
    readonly targetFileKey: string | null;
    readonly targetSymbol: string;
    readonly edgeKind: number;
    readonly flags: number;
  }>;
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
| **`stream2Edges`** | **Поток 2** — рёбра к другим файлам | `edges` → `EdgeCSR` | кэш `index.csr.bin`, слой **L2** |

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

Что показывают две записи рядом: сигнатура, вызовы и **все литералы** — одинаковые; операторы — тоже, кроме `-` (2 против 3: B пишет `result - penalty * 0.3`, A — `result + (-penalty * 0.3)`). Расходится **только** то, как записано ветвление (`if` 3/7, тернарник 7/0, `switch` 0/1) и сколько временных переменных (`let` 1/4). Функции — дубликат, который отличается **только формой записи**; то, что запись UU этого не видит, — **дефект нормализации**, а не свойство примера.

#### 1.4. Дефект: тернарник и `if` записаны разными словами

Это случай одного вида исходника — тела функции. Что единое и что нет для остальных видов (вид узла, сущность, значение в CSS, токен класса, разметка) и кто из четырёх продуктов что читает — единый документ §2.6. Правило одно на все виды: слой 1 пишет имя из словаря парсера как написано, слой 2 считает один кодек на вид исходника, канонизация — две ступени. Здесь — ступени на теле `calcScore`.

Сегодня нормализатор называет шаг по имени вида узла один в один. Имя — не наше: это словарь парсера (`ts.SyntaxKind` у ts-morph), запись берёт его строкой как написано. Дефект не в имени, а в том, что на этом всё заканчивается — второй ступени нет:

| Что написано | Слой 1 — имя из словаря | Слово в записи сегодня | Слой 2 — нормальная форма | Семейство · подвид |
| :--- | :--- | :--- | :--- | :--- |
| `if (…) {…} else {…}` | `IfStatement` | `if` | `BRANCH` | `BRANCH` · `if` |
| `cond ? a : b` | `ConditionalExpression` | `cond` | **тот же узел**, что и `if`-с-присваиванием | `BRANCH` · `if` |
| `switch (x) { case … }` | `SwitchStatement` | `switch` | `BRANCH` — другой подвид | `BRANCH` · `switch` |
| `case` / `default` | `CaseClause` / `DefaultClause` | `case` | ветка `BRANCH` | `BRANCH` |
| `while (c) {…}` | `WhileStatement` | — | `LOOP` | `LOOP` · `while` |
| `for (; c;) {…}` | `ForStatement` | — | **тот же узел**, что и `while` | `LOOP` · `while` |
| `for (init; c; step) {…}` | `ForStatement` | — | `LOOP` — другой подвид | `LOOP` · `for` |
| `function f(a) {…}` | `FunctionDeclaration` | имя функции | **один узел** — функция | функция |
| `const f = (a) => {…}` | `ArrowFunction` | имя функции | **тот же узел**, пока в теле нет `this` и `arguments` | функция |

Тернарник — выражение, а `if` — оператор, поэтому словарь даёт им разные имена, и в слое 1 они разные — так и должно быть: это оригинал. Но это **одна конструкция**: выбор одного из двух путей по условию. Остановиться на имени вида — значит потерять это. Между A и B поменялось ровно это: `switch` / `if` / тернарник; всё остальное — те же вызовы, операторы, литералы, та же сигнатура.

**Как должно быть.** Канонизация — две ступени. **Эквивалентность:** тернарник и `if` с присваиванием — одно и то же, в нормальной форме они дают **один узел** (как `strong` / `b`); так же `while` и `for` без инициализации и шага. **Близость:** `switch` и цепочка `if` — *похожее, но не то же* (как `div` / `main` / `section`): у `switch` есть fallthrough и `break`, поэтому они остаются **разными узлами** одного семейства `BRANCH` — `BRANCH{switch}` против `BRANCH{if}`. Тогда при поиске совпадений тернарник и `if` стоят **рядом**, `switch` и `if` — чуть дальше, `switch` и `for` — сильно дальше.

#### 1.5. Где лежит результат стадии

Нормальная форма жила только внутри `tap.extract` — в базу она не пишется. Пишется её проекция для UU: кодируется `msgpackr`, сжимается `zstd` (уровень 1), уходит строкой в `record_blobs` под пространством имён `uu`. Одна строка `record_blobs` — `record_id`, `form_hash`, `form_blob`.

**Как запись читается обратно.** Поток 2 (`index.csr.bin`) при открытии сессии читается **целиком одним куском**: один `ArrayBuffer`, TypedArray поверх него, без копирования и без распаковки — там уже числа. Поток 1 в память не грузится: запись читается **по одной**, и только когда её назвала маска. `readBlob(recordId)` из `SagaStreamContext` достаёт строку, распаковывает `zstd`, декодирует `msgpackr` и возвращает объект. Для пары `calcScore` это два вызова — 301 и 302, — хотя в индексе их окружают записи всего репозитория. Отдельного «кэша записей в памяти» нет.

В том же проходе из **той же** нормальной формы `calcScore` проецируют тапы FA, CU и EU: FA берёт `calls`, `returns`, `branches`, `assignments` и слой 1 (`kind`), EU — вид узла сущности, CU эту запись не читает. Для `calcScore` это значит: `branches` в записи UU и `branches` в записи FA — из одной формы, а не два раза посчитаны. Один парсинг, одна форма, четыре проекции.

---

### Стадия 2. index — инвертированный индекс и отбор пары (Поток 2)

**Кэш.** Читает: `index.csr.bin` (слой L2) — `PostingCSR` и `EdgeCSR`. Пишет: ключи записи 301 и 302 в `postings`, снимок пересобирается.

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

Три последние строки — вид узла **как написано** (слой 1). Именно они расходятся у A и B, и именно по ним движок не видит пару: тернарник `7 / 0`, `switch` `0 / 1`, `let` `1 / 4`. В нормальной форме (слой 2) эти расхождения исчезают — §1.4.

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
общие ключи: 15 из 16 — containment выше порога  →  пара (301, 302) уходит в стадию filter
```

**Пара отбирается по пересечению.** Общая масса ключей у 301 и 302 высока: 15 из 16 общих (не общий только `uu:cf:step:switch` — есть лишь у B), и `containment` — доля общих ключей — выше порога отбора. Пара `(301, 302)` уходит в стадию `filter`.

**Что здесь нет.** Ни одного числа `0.85`, ни одного имени переменной `result` — только ключи наличия и кратности.

#### 2.5. Связи — `EdgeCSR`

`EdgeCSR` лежит рядом с `PostingCSR`, в том же `index.csr.bin`; в SQLite — таблица `edges`. Это направленный граф, по ребру на связь файла с другим файлом; обход в обе стороны — прямой (`fwdOffsets`) и обратный (`revOffsets`). У пары `(301, 302)` рёбер нет — две функции в двух файлах не импортируют друг друга, поэтому `stream2Edges` обеих записей пуст. Читают его фильтры стадии 3: `owner-part` и `shared-usages`.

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

| Правило | A | B | state | `x` |
| :--- | :--- | :--- | :--- | :--- |
| `signature.declaredName` | `calcScore` | `calcScore` | match | 1.0 |
| `signature.paramType` ×4 | `number` | `number` | match ×4 | 1.0, 1.0, 1.0, 1.0 |
| `signature.returnType` | `number` | `number` | match | 1.0 |
| `signature.returnValue` | литерал в тернарнике | литерал в `if` | match | 1.0 |

`signature` — категория, которая **не видит**, как написано тело.

#### 4.2. `structure.ts`

Считает пересечение мультимножеств видов узлов — по симметричной разности, нормированной на размер большего:

| Правило | A | B | state | `x` |
| :--- | :--- | :--- | :--- | :--- |
| `structure.ifStatement` | 3 | 7 | partial | 3 / 7 = 0.429 |
| `structure.variableDeclaration` | 1 | 4 | partial | 1 / 4 = 0.25 |
| `structure.switchStatement` | 0 | 1 | unavailable→mismatch | 0.0 |
| `structure.conditionalExpression` | 7 | 0 | mismatch | 0.0 |
| `structure.binaryExpression` | 37 | 46 | partial | 37 / 46 = 0.804 |
| `structure.functionCall` | 5 | 5 | match | 1.0 |
| `structure.returnStatement` | 1 | 3 | partial | 1 / 3 = 0.333 |

Числа в столбцах A и B — сосчитаны по исходнику (AST-разбор `calcScore`). Четыре строки — расхождение **формы записи**, не смысла: `if` и тернарник — одна конструкция, записаны по-разному; `let` — временные переменные B, которые подставляются при нормализации; `switch` — та же цепочка условий. С нормальной формой (единый документ §2.5) эти четыре строки дают match.

#### 4.3. `ast.ts`

Считает именованные листья — вызовы, операторы, литералы:

| Правило | A | B | state | `x` |
| :--- | :--- | :--- | :--- | :--- |
| `ast.callTargetName` | `{pow 1, sqrt 1, abs 2, round 1}` | то же | match | 1.0 |
| `ast.memberProperty` | то же | то же | match | 1.0 |
| `ast.operator` | `> ×7, < ×3, <= ×2, >= ×1, && ×3, * ×9, + ×4, - ×2, / ×2` | `> ×7, < ×3, <= ×2, >= ×1, && ×3, * ×9, + ×4, - ×3, / ×2` | partial: только `-` | 8 операторов из 9 равны |
| `ast.literalValue` | 14 уникальных, 27 вхождений | **то же самое** | match | 1.0 |
| `ast.identifierShape` | `result`, `bonus`… | то же | match | 1.0 |

Единственное расхождение — `-` (2 против 3): A пишет `result + (-penalty * 0.3)`, B — `result - penalty * 0.3`. Это одно и то же; алгебраическая нормализация (`x + (-y)` → `x - y`, единый документ §2.5) уравнивает их.

#### 4.4. `control-flow.ts`

Считает последовательности шагов — LCS цепочек и биграммы:

| Правило | A | B | state | `x` |
| :--- | :--- | :--- | :--- | :--- |
| `controlFlow.stepKind` | последовательность видов шагов; A пишет ветку тернарником, B — `if / else` | то же тело, записанное иначе | **не увидел** — дефект | сравнивает запись, а не смысл |
| `controlFlow.varKeyword` | `let` ×1 | `let` ×4 | partial | 1 / 4 = 0.25 |

В столбцах — то, что написано в исходнике. `stepKind` — место, где слепота движка видна всего прямее: шаги те же, записаны другими словами (`if` против `cond`), и LCS это считает как расхождение.

#### 4.5. Все match пары

```json
[
  { "category": "signature",   "rule": "signature.declaredName", "state": "match",   "x": 1.0 },
  { "category": "signature",   "rule": "signature.paramType",    "state": "match",   "x": 1.0, "correlationKey": "type:number" },
  { "category": "signature",   "rule": "signature.paramType",    "state": "match",   "x": 1.0, "correlationKey": "type:number" },
  { "category": "signature",   "rule": "signature.paramType",    "state": "match",   "x": 1.0, "correlationKey": "type:number" },
  { "category": "signature",   "rule": "signature.paramType",    "state": "match",   "x": 1.0, "correlationKey": "type:number" },
  { "category": "signature",   "rule": "signature.returnType",   "state": "match",   "x": 1.0 },
  { "category": "signature",   "rule": "signature.returnValue",  "state": "match",   "x": 1.0 },
  { "category": "structure",   "rule": "structure.ifStatement",  "state": "partial", "x": 0.429 },
  { "category": "structure",   "rule": "structure.variableDeclaration", "state": "partial", "x": 0.25 },
  { "category": "structure",   "rule": "structure.switchStatement", "state": "mismatch", "x": 0.0 },
  { "category": "structure",   "rule": "structure.conditionalExpression", "state": "mismatch", "x": 0.0 },
  { "category": "structure",   "rule": "structure.binaryExpression", "state": "partial", "x": 0.804 },
  { "category": "structure",   "rule": "structure.functionCall", "state": "match",   "x": 1.0 },
  { "category": "structure",   "rule": "structure.returnStatement", "state": "partial", "x": 0.333 },
  { "category": "ast",         "rule": "ast.callTargetName",      "state": "match",   "x": 1.0 },
  { "category": "ast",         "rule": "ast.memberProperty",      "state": "match",   "x": 1.0 },
  { "category": "ast",         "rule": "ast.operator",            "state": "partial", "x": 0.889 },
  { "category": "ast",         "rule": "ast.literalValue",      "state": "match",    "x": 1.0 },
  { "category": "ast",         "rule": "ast.identifierShape",     "state": "match",   "x": 1.0 },
  { "category": "control-flow", "rule": "controlFlow.varKeyword", "state": "partial", "x": 0.25 }
]
```

Каждый match: категория, правило, состояние (`match` / `partial` / "mismatch" / `unavailable` / `notApplicable`), `x` — доля совпадения. Веса категорий и порог в match **нет** — их применяет `evidence`.

Строка `controlFlow.stepKind` в этот список не входит: её `x` — LCS двух цепочек, записанных по-разному, — из исходника не выводится, а число движка эталоном не является. Состояние — `partial`: начала цепочек совпадают (`var:let, bin, call, bin, bin, call, bin`), дальше A пишет `if, assign, cond`, B — `switch, case, var:let, if`.

> **Числа в стадиях 1–4 — из исходника**, AST-разбор двух `calcScore` из `duplicates.md`: `if` 3/7, тернарник 7/0, `switch` 0/1, `let` 1/4, операторы и литералы по одному. Их можно проверить глазами по коду в начале файла. Баллы движка эталоном не являются: движок сравнивает запись, а не смысл.

---

### Стадия 5. decision-maker — `evidence`: из match — балл

Стадия `decision-maker` берёт match и применяет политику: `@md-code/utils/evidence` считает балл пары, Union-Find собирает клоны в группы. При смене только весов (`L4_POLICY_ONLY`) пересчёт идёт по `match_cache` — без вызова TS и матчеров.

**Кэш.** Читает: `match_cache` (слой L3). Пишет: `verdicts_cache` (слой L4) в `index.sqlite`.

#### 5.1. Взвешенная сумма по категориям

Параметры UU (то, что хешируется в `l4Policy`): `signature` 0.2, `structure` 0.3, `ast` 0.3, `control-flow` 0.2; `ConfidenceConf = { alpha: 1, beta: 1, m: 5, penaltyExponent: 1, decay: 0.5 }`; `threshold = 0.41`.

**Что говорит исходник — до всякого движка.** По коду (AST-разбор `calcScore` A и B): сигнатура, вызовы, **все литералы** — идентичны; операторы — тоже, кроме `-` (2 против 3, а `x + (-y)` и `x - y` — одно и то же). Расходится **только запись** ветвления (`if` 3/7, тернарник 7/0, `switch` 0/1) и число временных переменных (`let` 1/4). Это дубликат, отличающийся только формой записи.

**Что даёт движок.** По match из стадии 4 он выдаёт `NoMatch` — и это **дефект**: он сравнивает, как написано, и строки `if` против `cond` для него — расхождение. С нормальной формой (единый документ §2.5: тернарник ≡ `if`-с-присваиванием, одноразовая переменная подставляется, `x + (-y)` → `x - y`) записи A и B равны, и вердикт — `Duplicate` **независимо от весов и порога**.

| Категория | Что сравнивает | A против B по исходнику | Движок видит | После нормализации |
| :--- | :--- | :--- | :--- | :--- |
| `signature` | имя, типы параметров, возврат | идентичны | match | match |
| `ast` | вызовы, операторы, литералы | идентичны, кроме `-` (`+ (-y)` ≡ `- y`) | почти равно | match |
| `structure` | виды узлов | расходится **только** записью ветвления и `let` | расхождение | match |
| `control-flow` | последовательность шагов | то же тело, другими словами | расхождение | match |
| **ИТОГО** | | **дубликат** | **`NoMatch` — дефект** | **`Duplicate`** |

Числа-баллы движка здесь не приводятся как эталон: они зависят от порога и весов, а с ненормализованной записью дубликат держится на грани. Вывод примера от них не зависит.

**Это неправильная работа пакета.** Функции — дубликат: они делают одно и то же. Причина в конструкции: матчеры сравнивают форму записи (`if` против `switch(true)`, тернарник против `if / else` с промежуточной переменной, `let` 1 против 4), а не то, что функция делает. Прежняя архитектура слепа к такому совпадению: она узнаёт клоны той же формы и теряет клоны того же поведения.

Движок не увидел дубликат потому, что `structure` и `control-flow` сравнивают запись: `if` против `cond`, шаги другими словами. Для этой пары вердикт — `Duplicate`.

**Как должно быть.** Канонизация — две ступени, и путать их нельзя:

| Ступень | Пара | Аналогия | В нормальной форме |
| :--- | :--- | :--- | :--- |
| **Эквивалентность** | `c ? a : b` и `if (c) x = a; else x = b;` | `strong` / `b` — одно и то же | **один узел** |
| **Близость** | `switch (true) { case … }` и цепочка `if / else if` | `div` / `main` / `section` — не одно и то же | разные узлы одного семейства `BRANCH` |

`switch` ≠ `if`: у `switch` есть fallthrough, `break` и своя область видимости кейса. Расстояние при поиске: тернарник ↔ `if` — **ноль**; `switch` ↔ цепочка `if` — **небольшое**; `switch` ↔ `for` — **большое**.

A и B совпадают не потому, что `switch` притворился `if`, а потому, что тернарники и `if`-с-присваиванием совпали точно (ступень 1), а `switch` против цепочки — близко (ступень 2). Для этого запись приводится к **общей нормальной форме** (`ts-canonical-ir.ts` из `@md-code/utils/normalize/ast` — одна для UU и FA, без префикса): условное присваивание → `SELECT`, одноразовая переменная подставляется, `x + (-y)` → `x - y`. `kind` при этом остаётся оригиналом — его читают правила FA (единый документ §2.5).

#### 5.2. Union-Find

Сегодня движок отвечает `NoMatch` — пара не проходит порог, и в группу её не берут. С нормальной формой вердикт — `Duplicate`, и `@md-code/utils/algos/union-find` объединяет 301 и 302 в один кластер, как `301, 302, 303` в `InvertedCSR.md`. Группа — это группировка вердикта, отдельного сообщения не даёт.

**Что из этого следует.** Нормальная форма функции — **одна на UU и FA**, без префикса: `ts-canonical-ir.ts` из `@md-code/utils/normalize/ast` (единый документ §2.5). Тернарник и `if`-с-присваиванием в ней неразличимы; `switch` и цепочка `if` — разные узлы одного семейства. UU берёт из неё мультимножества, FA — поля для YAML-запросов; `kind` остаётся оригиналом. Без этой формы UU не видит данный дубликат.

---

### Стадия 6. report — вердикт и куда он уходит

Плагин возвращает вердикты как `SagaOutput` — по вердикту на сообщение ESLint и HTML-страницу; в базу отчёт не пишется.

**Кэш.** Читает: `verdicts_cache` (слой L4). Пишет: **ничего** — отчёт в базу не пишется.

`runSaga` возвращает вердикты плагину как `SagaOutput` (`verdictsDelta`, `diagnostics`, `htmlPayload` — §1.4). Дальше плагин делает две вещи, и обе — его работа:

1. **`context.report()`** — по вердикту на сообщение ESLint: «A repeats B — confidence … that these are the same shape». Вердикт `Duplicate` даёт сообщение; сегодня движок отвечает `NoMatch`, и сообщения нет.
2. **HTML-страница** (`htmlPayload` → `report/html`) — та же выборка для просмотра, пишется атомарно.

Итого путь вердикта: `records + index → filter → matcher → evidence → verdicts_cache → ESLint / HTML`.

---

## Те же два файла через FA — второй проход

Те же `calcScore` A/B дважды — через UU и через FA: тот же механизм, те же шесть стадий; разное — только то, что тап FA положил в `stream1Form`, и запросы YAML.

**Кэш.** Читает: запись FA из `record_blobs` (слой L1) — тап FA написал её в том же проходе по тому же `SourceFile`, рядом с записью UU. Пишет: **ничего** — verdict FA живёт один прогон.

### Общая структура: что одно, что слот продукта

| Стадия | Механизм — одно | Кто делает | FA кладёт в слот |
| :--- | :--- | :--- | :--- |
| 1. normalize | один парсинг, `NormalizerTap.extract → EmittedRecord[]` → `records`, `record_blobs` | плагин ведёт, FA даёт тап | запись файла и запись каждого куска — как написано |
| 2. index | `postings` → `PostingCSR`, `edges` → `EdgeCSR` | плагин | ключи `fa:infer:<путь>=<значение>` из YAML |
| 3. filter | маски BitSet по индексу; то, что требует другого файла, — по записи | `matches()` | `where` правил и `entities[].infer` |
| 4. matcher | читает Поток 1 только для отобранного | `matches()` | остаточная часть `rules[].infer` |
| 5. decision-maker | применяется политика | продукт в `runSaga` | `dedupeBy`, severity, группировка |
| 6. report | `SagaOutput` → `context.report()` + HTML | плагин | текст сообщения из YAML `report` |

Запросы исполняет **существующая** функция `matches()` (`packages/follow-architecture/entities/queries.ts`) — та же, что для всех `where` / `infer` / `when` (единый документ §4.0). Индекс стоит перед ней: `equals`, `in`, `isNull` отвечаются маской, остаток — той же функцией по записи.

### Стадия 1. normalize — что функция написала → запись FA (Поток 1)

**Кэш.** Читает: `files` (слой L0). Пишет: `record_blobs` в `index.sqlite` (слой L1) — по одной строке на запись: проекция **той же** нормальной формы `calcScore`, взятая под вопросы YAML, сжатая `msgpackr` + `zstd`.

Тап FA читает `calcScore.ts` тем же проходом, что и тап UU. В `stream1Form` — запись куска `calcScore` с теми полями, которые уже собирает `entities/ast/tree.ts` (`kindFact`) и `entities/ast/kind.ts`:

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
  ],
  "stream2Edges": []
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

Ключ `kind.own=FunctionDeclaration` лежит между `offsets[0] = 0` и `offsets[1] = 2`. Ключей `…=JSDoc`, `…length>3`, `…component=true` в индексе нет — ни одна запись на них не отвечает. Связей (`EdgeCSR`) нет: функции никуда не импортируются, `stream2Edges` обеих записей пуст.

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

`no-props-drilling` — `where` не пройден, до `infer` не дошло. Что спросил бы `infer`: `kind.chain` — путь вглубь от куска, вызовы **и** рендеры, снаружу внутрь (`entities/ast/depth.ts`). Для 301: `[calcScore, Math.sqrt, Math.abs]`, `length = 3`; условие `length > 3` ложно — и по предикату правило тоже молчит.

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
| Результат | `NoMatch` — **дефект**: функции дают одно число, это дубликат | `jsdoc-required` — два match; `no-props-drilling` — нет match |
| Кэш результата | `verdicts_cache` (слой L4) | только память, один прогон |
