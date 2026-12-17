Разница между ними не в устройстве движка, а исключительно в том, **откуда берутся правила нормализации и матчинга**:
* **EU, UU, CU:** Исполняют *жестко зашитые (hardcoded)* в TS-код доменные нормализаторы и матчеры (CU рендерит React/SCSS в чистый HTML/CSS; UU разбирает функции в AST/Control-flow; EU сводит интерфейсы и классы к объектам).
* **FA (Follow-Architecture):** Исполняет **динамически скомпилированные normalizers и matchers**, которые он прямо на лету собирает из конфигурационного файла **`architecture.yaml` / `architecture.md`**.

---

### Единый 5-этапный пайплайн для всех 4 продуктов

```
 [Исходный TS / SCSS / JSX код]
               │
               ▼  1. NORMALIZER (Потоковый проход ts-morph)
 ┌─────────────────────────────────────────────────────────┐
 │ EU/UU/CU: Статические TS/HTML/CSS нормализаторы         │
 │ FA:       Динамический нормализатор (по infer из YAML)  │
 └─────────────────────────────┬───────────────────────────┘
                               │
                               ▼  2. INDEXING & CSR
 ┌─────────────────────────────────────────────────────────┐
 │ EU/UU/CU: InvertedCSR (tag-bag, AST unigrams, css_role) │
 │ FA:       SymbolRefsCSR & EntityNodesCSR (entities, nodes)│
 └─────────────────────────────┬───────────────────────────┘
                               │
                               ▼  3. FILTER (Unary / Pairwise)
 ┌─────────────────────────────────────────────────────────┐
 │ EU/UU/CU: same-import, child-element, etc.              │
 │ FA:       ignore, where, when гейты ограничений         │
 └─────────────────────────────┬───────────────────────────┘
                               │
                               ▼  4. MATCHER
 ┌─────────────────────────────────────────────────────────┐
 │ EU/UU/CU: Чистые физические матчеры (styles, dom)       │
 │ FA:       Динамический эвалуатор правил (actions, rules)│
 └─────────────────────────────┬───────────────────────────┘
                               │
                               ▼  5. DECISION MAKER & EVIDENCE
 ┌─────────────────────────────────────────────────────────┐
 │ Единый движок @md-code/utils/evidence + Union-Find      │
 └─────────────────────────────────────────────────────────┘
```

---

### Как `architecture.yaml` / `architecture.md` формирует динамический контур FA

Файл `architecture.md` задает 4 фундаментальные секции: **`aliases`**, **`entities`**, **`nodes`** и **`rules`**. Они один-в-один отображаются на компоненты нашего общего пайплайна:

#### 1. Секция `entities` \\(\rightarrow\\) Динамический Normalizer
Нормализатор FA распиливает каждый файл и AST-узел не на абстрактные теги, а на конкретные архитектурные роли (**`resource`**, **`constant`**, **`domainFunction`**, **`state`**, **`action`**) по предикатам из блока `infer`:

* **Пример `resource`:**
  ```yaml
  slug: resource
  name: resource
  infer:
    or:
      kind: { own: { is: { equals: VariableDeclaration } } }
      initializer: { origin: { equals: fhirResource } }
  ```
  *Нормализатор FA:* встречая в AST `VariableDeclaration` с инициализатором `fhirResource`, вырезает атомарную сущность `entity: resource`.
* **Пример `constant`:**
  ```yaml
  slug: constant
  infer:
    kind: { own: { is: { equals: VariableDeclaration } } }
    mutable: { equals: false }
  ```
  *Нормализатор FA:* вырезает сущность `entity: constant`.
* **Пример `domainFunction` (`pureFunction`):**
  ```yaml
  slug: pureFunction
  infer:
    kind: { own: { is: { in: [FunctionDeclaration, MethodDeclaration, ArrowFunction] } } }
  ```
  *Нормализатор FA:* распиливает функции на `entity: pureFunction` (или `action` / `orchestrator` в зависимости от параметров).

---

#### 2. Секция `nodes` \\(\rightarrow\\) Маршрутизация и размещение в Индексе
Секция `nodes` определяет географию проекта (структуру папок и шаблонов файлов):

* **Пример шаблона node:**
  ```yaml
  slug: slice
  name: "{slice}.{v}"
  children:
    - { name: "{slice}.resource.ts", entity: [resource] }
  ```
* **Как это укладывается в Индекс (`SymbolRefsCSR`):**
  Точно так же, как CU прописывает теги `div > button` в `feature_postings`, FA записывает в индекс принадлежность файла к узлу `node: slice` и содержащиеся в нем сущности `entity: [resource]`.

---

#### 3. Секции `actions` и `rules` \\(\rightarrow\\) Динамический Matcher и Decision Maker
Секция `rules` задает сложные законы поведения и проверки ограничений между сущностями и узлами:

* **Матрицы `actions`:** Проверяют допустимые взаимодействия между сущностями (`import`, `call`, `read`, `mutate`, `assign`).
* **Правила `rules`:** Выполняют детальные проверки конструкций (например, `no-hidden-store`, `no-factories`, `import-flow`, `one-responsibility`).

---

### Сквозная таблица сопоставления всех 4 продуктов

| Компонент Пайплайна | CU / UU / EU (Дубликаты) | FA (Follow-Architecture) |
| :--- | :--- | :--- |
| **1. Normalizer** | **Статический:** Рендерит React/SCSS \\(\rightarrow\\) HTML/CSS (`div > button`), функции \\(\rightarrow\\) AST-unigrams, типы \\(\rightarrow\\) объекты. | **Динамический:** Вычитывает `architecture.yaml` и по предикатам `infer` распиливает файлы на `resource`, `constant`, `action`, `pureFunction`. |
| **2. Indexing** | **`InvertedCSR`:** Хранит атомарные признаки (`tag-bag`, `DOM shingles`, `css_role`, `AST unigrams`) в 31.8 МБ RAM. | **`SymbolRefsCSR`:** Хранит граф кросс-файловых ссылок `symbol_refs`, принадлежность к `nodes` и роли `entities` в 5.7 МБ RAM. |
| **3. Filter** | **Категориальные фильтры:** `same-import`, `child-element`, `known-duplicates`. | **Архитектурные гейты:** Фильтры `ignore`, `where`, `when` по путям и узлам. |
| **4. Matcher** | **Физические воркеры:** Сравнивают точные числа и иерархию деревьев (`styles.ts`, `structure.ts`). | **Динамический эвалуатор:** Валидирует матрицы `actions` и 17 правил `rules` (`no-factories`, `import-flow`). |
| **5. Decision Maker** | Применяет веса, затухания `runDiscount` и формулы `@md-code/utils/evidence` \\(\rightarrow\\) `decisions`. | Генерирует архитектурные ошибки `Finding` \\(\rightarrow\\) передает в `report/cli` и `report/html`. |

---

### Пример сквозного прогона FA-файла по пайплайну

Предположим, у нас есть файл `user.resource.ts`:

```typescript
// user.resource.ts
export const userResource = fhirResource({ type: 'User' }); // VariableDeclaration
export const DEFAULT_TIMEOUT = 5000;                       // VariableDeclaration (const)
```

1. **Normalizer (на базе `architecture.yaml`):**
   * Обнаруживает `fhirResource` \\(\rightarrow\\) присваивает сущности тип `entity: resource`.
   * Обнаруживает неизменяемую переменную `DEFAULT_TIMEOUT` \\(\rightarrow\\) присваивает тип `entity: constant`.
2. **Indexing (`SymbolRefsCSR`):**
   * Сохраняет в индекс: `file_id: 401`, `node: slice`, `entities: [resource, constant]`.
3. **Matcher / Evaluator (на базе `rules`):**
   * Проверяет правило `one-responsibility`: если в файле одновременно объявлены и `action`, и `pureFunction`, генерируется нарушение.
   * Проверяет правило `no-hidden-store`: убеждается, что в файле нет изменяемых глобальных переменных `let` / `var`.
4. **Decision Maker & Report:**
   * Сводные результаты передаются в единую систему отчетов `report/cli` и `report/html`.

---

### Итоговый вывод

Ваш взгляд полностью верен: **все 4 продукта строятся по абсолютно одинаковой схеме**. 

FA не является исключением из правил — это тот же самый пайплайн **Normalizer \\(\rightarrow\\) Index \\(\rightarrow\\) Filter \\(\rightarrow\\) Matcher \\(\rightarrow\\) Decision Maker**, в котором Normalizer и Matcher не зашиты намертво в JS-код, а **динамически генерируются из конфигурационного файла `architecture.yaml` / `architecture.md`**.
