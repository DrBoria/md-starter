# Styles-архитектура md-starter: что сделано и как это работает

> Объяснение «на пальцах»: что за контракт, что поменялось в движке
> follow-architecture, какие правила написаны, что они находят и что нет.
> Скриншоты — из `reports/architecture-overview.html` (перегенерирован
> полным прогоном по репозиторию).

---

## 1. Идея в двух словах

**Тема — это не «тёмная/светлая», а дизайн-контекст ситуации.** Выписка
пациента — тема `paper` (бумага, чернила, кляксы, рукописный шрифт); страница
записи — тема `minimal` (строгий однотонный фон, читаемый шрифт). Компоненты
одни и те же, вся покраска приходит из темы.

**Главный закон: как можно МЕНЬШЕ переменных, но больше ТЕМ.** Новый
визуальный вариант — новая тема (или вложенный `ThemeProvider`), а не новая
переменная в контракте. Чем уже контракт — тем проще тестировать компоненты:
компонент тестируется один раз на контракте, темы прогоняются отдельно.

Контракт описан в `packages/styles/README.md` (на английском). Его
enforcement — блок `STYLES` в корневом `architecture.yaml`, который
проверяется ESLint-правилом follow-architecture на каждом прогоне.

## 2. Сущности (entities) — зоны применения, а не внешний вид

Сущность — это **пара**: поверхность (`entity`) + то, что на ней лежит
(`entityContent`). Всё, что помещено на `X`, красится в `XContent`. Имя
отвечает на вопрос **ГДЕ используется**, а не КАК выглядит.

Каталог (весь цветовой контракт):

| Сущность | Зона применения |
|---|---|
| `section` / `sectionContent` | любая поверхность: страница, карточка, форма, ячейка |
| `highlighted` / `highlightedContent` | акцент: выделение, primary-действие, выбранная строка |
| `overlay` (+ `overlayContent`) | подложка над страницей (модалка, шторка) — **одна**, не три |

Запрещено: `color-red-1`, `color-brand`, `color-primary`, шкалы
`small/medium/large` для зон, дубли одной зоны (`overlay` + `overlayActive` +
`overlayBackground`).

**`disabled` — не сущность, а состояние** (`effects.interaction.disabled`):
модификатор любой зоны (opacity/grayscale поверх текущей пары), а не
фиксированная серая пара — иначе «disabled primary» и «disabled passive»
схлопываются в один серый.

**Статусы (error/warning/success/info) — темы зоны, а не переменные.**
Компонент со статусом оборачивается вложенным `ThemeProvider`, который
переопределяет `section/sectionContent`. Консистентность через весь проект
обеспечивается одним общим источником `themes/semantics.ts`, из которого
собираются все статусные темы всех дизайн-тем. Hue консистентен, подача
тематическая (красные чернила на бумаге vs строгая плашка). Если статус
обязан выглядеть абсолютно одинаково везде — это базовый цвет в `baseTheme`,
который темы не переопределяют.

## 3. Целевой контракт темы (что переписано в README)

- **colors** — только пары сущностей выше. Убраны
  `warning/error/successBackground+Content`, `labelBackground/Content`,
  `overlayBackground`, `overlayActive`, `disabled/disabledContent`.
- **shadows** — по зонам, не по размеру:
  `section` (покоящаяся поверхность), `notification` (всё, что всплывает над
  страницей: модалки, тосты, тултипы, дропдауны), `content` (text-shadow:
  чернила/кляксы/свечение текста).
- **effects** — только универсальные браузерные механизмы:
  `texture` (текстура поверхности) + `interaction { hover, active, focus,
  disabled }` (готовые CSS-фрагменты состояний). `glow`/`depth` со шкалами
  `soft/medium/strong` убраны: glow выводится из `colors.highlighted`
  (`color-mix`), depth.inner — это `interaction.active` или тень зоны,
  depth.outer — `shadows.*`.
- **geometry** — одно поле `shape` (силуэт: `none`/polygon/path). `radius`
  был дублем `border.radius`, `ragged`/`cut` — частные случаи одного
  clip-path, `border.cut` — параметр генерации shape внутри темы.
- **border** — `radius` + `size`. **font** — семейства по назначению
  (text/title/code) + типографская шкала. **offsets** — семантические зоны
  (`page`, `section`, `betweenElements`, `elementContent`), ритм от
  `basicOffset`. **media queries** — только в `ThemeProviderWrapper`.

## 4. Что поменялось в движке follow-architecture

Движок generic: факты собирает он, политику пишет YAML. Все изменения —
расширения фактов, без проектных имён. Лежат в changes, не закоммичены.

### 4.1. CSS-шаблон определяется СОДЕРЖИМОСТЬЮ, а не именем тега

Было: фасет читал только шаблоны с тегами `styled.*`/`css`.
`createGlobalStyle` (GlobalStyles) и `keyframes` (анимации модалок) молча
пропускались — правила по стилям на них не срабатывали.

Первый вариант (опция `cssTags` со списком тегов) был отвергнут как
не-generic: почему у одного домена привилегия в опциях инструмента?

Стало: `isCssDocument(text)` в `css/index.js` — **любой** tagged template
предлагается грамматике:
- postcss парсит подставленный текст (`${expr}` → пробелы той же длины,
  позиции сохраняются);
- каждое объявление проверяется по словарю свойств css-tree: `--custom` —
  да, вендорный префикс/hack снимается парсером (`-webkit-box-shadow` →
  `box-shadow`), `$var` — нет (другой синтаксис);
- селектор не открывается `{`/`[`/кавычкой (это JSON/INI-блок);
- есть структура и хотя бы одно известное свойство.

Проверено на 25+ кейсах: CSS во всех формах читается, SQL/GraphQL/HTML/
JSON/YAML/TOML/prose/пустые — нет. Имя тега остаётся фактом (`tag`), не
гейтом. Никаких списков тегов и опций не осталось.

### 4.2. Вложенные members у type-деклараций

`interface`/`type` теперь несут рекурсивные `members` — та же форма факта,
что у object literal (`memberFacts`). `ThemeInterface.colors.section`
читается как факт так же, как `colors.section` в литерале темы. Глубина
ограничена (MAX_MEMBER_DEPTH=4), type-ссылки не разыменовываются (это работа
чекера, не синтаксиса).

### 4.3. `export default {…}` — кандидат

Публикация значения без биндинга (`export default {…}` в border.ts,
font.ts, elements.ts) теперь кандидат с именем `default` и facts
инициализатора — иначе файл из одного опубликованного значения не имел
куска, который роль могла бы описать. `export default name;` — НЕ кандидат
(публикация существующего куска, не новый кусок).

### 4.4. Роль может описывать module scope файла

`classifyRoles(candidates, roles, arch, fileFacts)`: если ни один кусок не
получил роль, первый infer, совпавший с facts ФАЙЛА, описывает module scope.
Так баррели (`index.ts`, `colors.ts` — только re-exports, без деклараций)
получают роль `barrel` и перестают быть «has no role».

### 4.5. Отчёты называют конкретные нарушающие токены

`listFactVars` теперь проходит сквозь композицию (`or`/`and`/`xor`/`not` —
словарь берётся из `COMPOSITION_OPS` queries, не хардкодится) в совпавшую
ветку и сквозь `where/by`-сужение вглубь. Раньше finding писал
«`ThemeInterface` declares colours outside the catalog (`ThemeInterface`)»;
теперь — «(`overlayActive, disabled, disabledContent, warningBackground, …`)».

### 4.6. Фикс графа overview: стрелки под плашками

В `report/user-report/src/utils/layout.js` вертикальные дорожки стрелок
раздавались фиксированным шагом `exitX + gap*0.15 + n*9`. При ~10+ стрелках
из одной плашки шаг перерастал полосу между колонками, и вертикальный забег
с наконечником оказывался внутри соседней плашки (кривые диагонали, стрелки
под плашками). Теперь дорожки считаются заранее и распределяются равномерно
внутри пустой полосы. Проверено в браузере на графе `apps` (30 стрелок,
6 плашек): 0 точек под плашками, все 30 наконечников горизонтально на краю.

### 4.7. Фикс счётчика вкладки Code Roles

Вкладка показывала `stats.edges` (83 — рёбра графа), а список — роли (12).
Теперь `stats.roles`. На скриншоте ниже — 15 ролей, счётчик 15.

## 5. Какие правила написаны в architecture.yaml

Блок `STYLES` (с каталогом сущностей в комментариях). Политики — только в
YAML, движок о них не знает.

### Правила по тому, что компонент ЧИТАЕТ (css-факты):

| Правило | Что требует | Что находит сейчас |
|---|---|---|
| `css-block-documented` | комментарий над каждым стиль-блоком | почти все блоки без комментариев |
| `css-no-raw-values` | никаких typed length/colour — тема или формула | `16px`, `#fff`, `1fr` и т.п. в компонентах |
| `css-var-not-from-theme` | никаких hand-named `var(--…)` | ручные var в стилях |
| `css-token-family-by-property` | glyphs читают `…Content`, поверхности — нет | `color: theme.colors.highlighted` (Calendar viking), `background: …Content` (Toasts) |
| `css-entity-catalog` | только токены каталога | `warningBackground` (Badge), `disabled`/`glow` (Calendar), `overlayBackground`/`overlayActive` (Modals), `labelBackground` (Button viking) |
| `css-shadows-by-zone` | тени по зонам + text-shadow только `content` | `shadows.small/medium/large` в Toasts, Modals, Header, Card… |
| `css-effects-universal` | никаких glow/depth шкал | `effects.glow.medium`, `effects.depth.inner.soft` в темах компонентов |
| `css-geometry-shape` | один силуэт `geometry.shape` | `geometry.ragged` в Button/Calendar/Pagination |
| `css-states-from-theme` | состояния — фрагмент темы, не хардкод | `translateY(-2px)` в `&:hover` тем компонентов |
| `css-motion-from-theme` | ритм — значение темы | `0.2s`, `0.3s`, cubic-bezier в компонентах |

### Правила по тому, что тема ОБЪЯВЛЯЕТ (members-факты):

| Правило | Что находит |
|---|---|
| `theme-contract-colors` | в `ThemeInterface` и каждой теме: `overlayActive, disabled, disabledContent, warningBackground, warningContent, errorBackground, errorContent, successBackground, successContent, labelBackground, labelContent, overlayBackground` |
| `theme-contract-shadows` | `small, medium, large` вместо зон |
| `theme-contract-effects` | группы `glow, depth` |
| `theme-contract-geometry` | `radius, ragged, cut` вместо `shape`; `border.cut` |

Спрашиваются и у interface (`members`), и у литерала
(`kind.initializer.members`) — один факт, два места записи формы.

### Новые роли:

- **`theme`** — object literal с группами токенов (`colors/shadows/effects/
  geometry/offsets/font`). Данные: читают все, пишут — никто (тема
  заменяется, не патчится).
- **`themeData`** — отдельная группа токенов (`zIndexes`, `border`,
  `basicOffset`, breakpoints) в `packages/styles/themes`.
- **`barrel`** — опубликованная поверхность пакета: только re-exports, без
  деклараций. `no-re-exports` его exempts.
- **`sharedTypes`** захомлен и в UI-пакетах (props-типы компонента локальны),
  и в `packages/styles` (контракт темы). `jsdoc-required` теперь требует
  function-shape куска — type alias не «компонент без JSDoc».

### Что НЕ находится (осознанно):

- CSS-шаблоны не-CSS (sql/graphql/prose) — не читаются фасетом вообще;
- пустые шаблоны и комментарии-онли — не стиль-блоки;
- `export default name;` — не новый кусок;
- type-ссылки (`SomeReference`) — не инлайн-форма, members не строятся;
- `:root`/`::after` — не состояния, `css-states-from-theme` их не судит;
- future-свойство в реальном CSS-контексте (`.a { color: red; some-future-prop: 1 }`)
  читается (контекст CSS), а одиночное `some-future-prop: 1` — нет.

## 6. Как подключено к ESLint

- `@md-code/follow-architecture: file:../follow-architecture` — в root и
  `packages/eslint` package.json;
- `packages/eslint/architecture.js` — единый wiring: конфиг
  `architecture.yaml` от корня (по `__dirname`), skip-list, opt-in overview
  (`LINT_OVERVIEW=1 pnpm lint:overview`);
- подключён ОДИН раз — `packages/follow-architecture/eslint.products.config.mjs`
  (общий процесс на весь репо, turbo-задача `lint:products`); в пакетных
  конфигах (`styles`, `components`, `sections`, uu/eu/cu) его больше нет.

Реальный прогон: `npx eslint themes/viking.ts themes/types.ts` в styles —
9 errors с именами токенов; `npx eslint default/overlays/Modals/styles.ts`
в components — 16 errors. Полный overview: 1731 findings, 451 файл.

## 7. Скриншоты

### 7.1. Overview: масштаб

![summary](arch-explain/01-summary.png)

15 nodes, 15 code roles, 28 invariants, 1744 findings на полном прогоне
(после раунда 2: +2 tailwind-правила). Категории: invariant 1067,
structure 619, codeRole 58.

### 7.2. Code Roles: список ролей (счётчик исправлен)

![roles](arch-explain/02-roles.png)

Счётчик вкладки = число ролей (15), не рёбер графа. Видны новые роли
`theme`, `themeData`, `barrel` рядом со старыми.

### 7.3. Роль `theme`: граница и реальные примеры

![theme role](arch-explain/03-theme-role.png)

Карточка роли: infer по форме инициализатора, actions (declare/export/
import/read/call — кто смеет), homes (`packages/styles/themes/**`),
реальные примеры из репозитория (viking, liquidGlass, baseTheme,
nativeBaseTheme) и граф границы роли.

### 7.4. Findings: theme-contract правила

![contract findings](arch-explain/04-findings-contract.png)

Фильтр `theme-contract`: каждый finding называет конкретные легаси-токены
и даёт fix по README (статус → тема из semantics, disabled → interaction,
overlay* → одна сущность).

### 7.5. Граф: стрелки больше не под плашками

![graph fixed](arch-explain/05-graph-arrows-fixed.png)

Граф узла `apps`: 30 стрелок, 6 плашек. Все вертикальные забеги в пустых
полосах между колонками, наконечники горизонтально на краю плашки.
Проверено программно: 0 точек под плашками.

### 7.6. Invariants: список правил

![invariants](arch-explain/06-invariants.png)

### 7.7. Invariant detail: условие правила

![invariant detail](arch-explain/07-invariant-detail.png)

Правило расписано как plain-условие по фактам (members/where/by) — видно,
что именно спрашивается у формы темы.

### 7.8. Finding detail: нарушение в контексте

![finding detail](arch-explain/08-finding-detail.png)

`css-entity-catalog` на Badge: `theme.colors.warningBackground` вне
каталога, с fix-текстом и графом места нарушения.

## 8. Итоговая архитектура

```
packages/styles/README.md        ← контракт (что требуем)
architecture.yaml (STYLES блок)  ← enforcement (правила по фактам)
follow-architecture              ← generic движок фактов:
  css/index.js    isCssDocument  ← CSS по содержимому, не по имени тега
  ast/types.js    members nesting← форма темы читается и как type, и как value
  ast/index.js    export default ← опубликованное значение — кандидат
  classify.js     file-level role← баррели описываются ролью
  invariants      report vars    ← finding называет нарушающие токены
  layout.js       lane routing   ← стрелки в пустых полосах
packages/eslint/architecture.js  ← wiring в ESLint
```

Компонент знает только узкий контракт (3 пары сущностей + состояния +
зоны теней + shape + семантические отступы/шрифты). Вся покраска — в темах.
Новый дизайн — новая тема, ноль правок в компонентах. Линтер требует
именно этого на каждом прогоне.

---

## 9. Раунд 2 (2026-11-18): что ещё исправлено

### 9.1. Граф: плашка без дома теперь называет РОЛЬ

Раньше роль без declared place рисовалась плашкой с заголовком
«(no declared place)» — было непонятно, что это за роль. Теперь заголовок
всегда — имя роли (`helper`, `shared type`, …), а отсутствие дома — отдельная
строка-пометка «no home — lives beside its caller». Это не ошибка: helper и
sharedTypes намеренно бездомные (живут рядом с тем, кто их зовёт), и граф
теперь это говорит, а не прячет за заглушкой.

### 9.2. Real example: подсвечено ИМЕННО то, что сматчилось

Раньше карточки `cssVariable`, `styleInversion`, `styledBlock` показывали
три одинаковых окна кода без пометок. Теперь пример подсвечивает строки,
которые caught infer роли — диапазоны строятся из САМИХ infer-фильтров роли
(тем же `hitOf`, которым движок классифицирует), поэтому подсветка не может
разойтись с классификацией:

- `cssVariable` → подсвечена декларация с `var(--…)` (`gap: calc(var(--basic-padding) * 2)`);
- `styleInversion` → подсвечены декларации состояния, меняющие пару (`color`/`background-color` в `&:hover`);
- `styleSurface` → декларации подложки (`border`, `background`);
- `styleContent` → декларации глифов (`color`);
- `styledBlock` → весь шаблон (у роли нет более узкого требования).

Плюс: именованный кусок теперь «лицо» роли — раньше первым примером
`pureFunction` могла оказаться анонимная стрелка-интерполяция внутри
CSS-шаблона (формально хелпер, но окно выглядело как CSS без объявления).

### 9.3. apiRequest: библиотека — это факт, а не тишина

Проблема была в `resolveImport`: резолв вне сканируемого репо
(node_modules) возвращал `null`, поэтому `calls[].module` для `useQuery`
из `@apollo/client` был пуст и infer `module startsWith "@apollo/client"`
никогда не срабатывал.

Исправлено generic-но: import map теперь хранит СПЕЦИФИКАТОР как написан
(`@apollo/client`, `react`, `fs`), когда файл не резолвится в репо. Ребра
получают флаг `external` (модуль не в списке файлов репо), и проверка
отношений пропускает библиотечные рёбра — политика о библиотеках живёт в
YAML (`apiRequest` infer по `calls.module`), а не в движке. Проверено
реальным прогоном: хук с `useQuery` → `apiRequest` («belongs in
packages/api»), компонент, сам зовущий транспорт → тоже `apiRequest`,
компонент через репо-хук → остаётся `component`. `styled-components` и
`react` больше не дают ложных relation-findings.

### 9.4. Tailwind: классы из const-строки + два правила

`tailwindcss` уже был в зависимостях движка, классы читались через сам
Tailwind. Не хватало двух вещей — обе добавлены:

1. **Const-строка как class list.** `const ButtonTheme = "text-[#fff] p-2"`
   + `className={ButtonTheme}` теперь читается: фасет следует за именем к
   статической строке того же файла (`kind.initializer.value`). Только
   доказуемо статичное: `let` с переприсваиванием, шаблон с интерполяцией,
   `cn(...)` — не читаются. Проверено тестами и реальным прогоном.
2. **Правила в architecture.yaml:**
   - `tailwind-no-arbitrary` — `text-[#fff]`, `w-[13px]` это хардкод мимо
     темы; finding называет конкретный класс;
   - `tailwind-colours-from-theme` — утилита, красящая цветом из дефолтной
     палитры Tailwind (`bg-red-500`, `text-white`), нарушает каталог
     сущностей; цвет должен приходить из темы.

Реальный прогон: `CardView` с `className={ButtonTheme}` получил
`tailwind-no-arbitrary` с именем `text-[#fff]`; `PaletteCard` с
`bg-red-500 text-white` получил `tailwind-colours-from-theme`.

### 9.5. Тесты

48 файлов / 454 теста зелёные. Новые:
`tests/facets/external-modules.test.mjs` (specifier-факт, apiRequest,
section-граница, библиотеки не судятся как репо-отношения),
`tests/report/role-example-marks.test.mjs` (подсветка точно по infer),
`tests/report/access-graph.test.mjs` (имя роли на бездомной плашке),
плюс tailwind-тесты на const-строки.

### 9.6. Скриншоты раунда 2

Плашки ролей теперь названы, бездомность — пометка, а не заголовок:

![role box named](arch-explain/09-role-box-named.png)

`cssVariable`: подсвечена ТОЛЬКО декларация с `var(--…)` — вот чем эта
роль отличается от остальных:

![cssVariable marked](arch-explain/10-cssvariable-marked.png)

`styleInversion`: подсвечены декларации состояния, меняющие пару
(`color` + `background-color` в `&:hover`):

![inversion marked](arch-explain/11-inversion-marked.png)

`styledBlock`: у роли нет узкого требования — подсвечен весь шаблон:

![styleBlock marked](arch-explain/12-styleblock-marked.png)

`helper`: первым примером теперь именованная функция (`Integer`), а не
анонимная стрелка-интерполяция внутри CSS:

![helper named example](arch-explain/13-helper-named-example.png)

Tailwind-правила на реальном репо: `tailwind-colours-from-theme` ловит
`bg-red-500`, `text-white`, `border-gray-300` в компонентах keystone:

![tailwind findings](arch-explain/14-tailwind-findings.png)

![tailwind invariants](arch-explain/15-tailwind-invariants.png)
