---
version: alpha
name: T3 Code
description: "Дизайн-система рабочего интерфейса T3 Code 0.1.7 для агента. Стандартные desktop/web темы и правила применения."
colors:
  shared:
    primary-foreground: "#fff"
    info: "oklch(62.3% .214 259.815)"
    success: "oklch(69.6% .17 162.48)"
    warning: "oklch(76.9% .188 70.08)"
    guest: "oklch(66.7% .295 322.15)"
  dark:
    background: "#000"
    foreground: "oklch(97% 0 none)"
    muted-foreground: "oklch(70.8% 0 none)"
    card: "color-mix(in srgb, oklch(14.5% 0 none) 97%, white)"
    secondary: "rgb(255 255 255 / 3%)"
    accent: "rgb(255 255 255 / 4%)"
    border: "rgb(255 255 255 / 8%)"
    input: "rgb(255 255 255 / 11%)"
    message-surface: "color-mix(in srgb, oklch(14.5% 0 none) 92%, white)"
    primary: "oklch(0.571 0.21 264)"
    error: "color-mix(in srgb, oklch(63.7% .237 25.331) 90%, white)"
    error-foreground: "oklch(70.4% .191 22.216)"
    info-foreground: "oklch(70.7% .165 254.624)"
    success-foreground: "oklch(76.5% .177 163.223)"
    warning-foreground: "oklch(82.8% .189 84.429)"
    guest-foreground: "oklch(83.3% .145 321.434)"
    sidebar: "#000"
    sidebar-foreground: "#f1f3f7"
    sidebar-muted-foreground: "#a3a3a3"
    sidebar-secondary-label: "#8f8f8f"
    sidebar-control-surface: "#0a0a0a"
    sidebar-accent: "#191a1d"
    sidebar-accent-foreground: "#f7f9ff"
    sidebar-input: "rgb(255 255 255 / 18%)"
    sidebar-row-hover: "rgb(241 243 247 / 8%)"
    sidebar-row-active: "rgb(241 243 247 / 11%)"
    sidebar-row-selected: "rgb(241 243 247 / 7%)"
  light:
    background: "oklch(99.2% 0 0)"
    foreground: "oklch(21% .006 285.885)"
    muted-foreground: "oklch(55.2% .016 285.938)"
    card: "#fff"
    secondary: "oklch(98.5% 0 none)"
    secondary-foreground: "oklch(27.4% .006 286.033)"
    accent: "oklch(96.7% .001 286.375)"
    border: "oklch(92% .004 286.32)"
    input: "oklch(87.1% .006 286.286)"
    message-surface: "color-mix(in srgb, oklch(92% .004 286.32) 55%, oklch(96.7% .001 286.375))"
    primary: "oklch(0.488 0.217 264)"
    error: "oklch(63.7% .237 25.331)"
    error-foreground: "oklch(50.5% .213 27.518)"
    info-foreground: "oklch(48.8% .243 264.376)"
    success-foreground: "oklch(50.8% .118 165.612)"
    warning-foreground: "oklch(55.5% .163 48.998)"
    guest-foreground: "oklch(59.1% .293 322.896)"
    sidebar: "oklch(98.5% 0 none)"
    sidebar-control-surface: "oklch(96.7% .001 286.375)"
    sidebar-row-hover: "oklch(99.2% 0 0)"
    sidebar-row-active: "#fff"
    sidebar-row-selected: "#fff"
typography:
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui, sans-serif'
    fontSize: "0.875rem"
    lineHeight: "1.25rem"
    fontWeight: 400
  label:
    fontSize: "0.75rem"
    lineHeight: "1rem"
  compact-meta:
    fontSize: "0.6875rem"
    lineHeight: "1rem"
  dense-meta:
    fontSize: "0.625rem"
    lineHeight: "0.875rem"
  code:
    fontFamily: 'ui-monospace, "SF Mono", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace'
    fontSize: "13px"
rounded: { xs: "0.25rem", sm: "0.375rem", control: "0.5rem", panel: "0.75rem", dialog: "1rem", large: "1.25rem" }
spacing: { half: "0.125rem", unit: "0.25rem", tight: "0.375rem", control: "0.5rem", row-inset: "0.625rem", gutter: "0.75rem", section: "1rem", desktop-gutter: "1.25rem", roomy: "1.5rem" }
motion:
  control: { duration: "150ms", timingFunction: "cubic-bezier(.4, 0, .2, 1)" }
  dialog: { duration: "200ms", timingFunction: "cubic-bezier(.4, 0, .2, 1)" }
  drawer: { timingFunction: "cubic-bezier(.32, .72, 0, 1)" }
  toast: { duration: "500ms", timingFunction: "cubic-bezier(.22, 1, .36, 1)" }
components:
  button-primary-dark: { backgroundColor: "{colors.dark.primary}", textColor: "{colors.shared.primary-foreground}", rounded: "{rounded.control}", height: "2rem" }
  button-primary-light: { backgroundColor: "{colors.light.primary}", textColor: "{colors.shared.primary-foreground}", rounded: "{rounded.control}", height: "2rem" }
  sidebar-row: { rounded: "{rounded.control}", height: "2rem" }
  menu-popup: { rounded: "{rounded.control}", padding: "{spacing.unit}" }
  dialog: { rounded: "{rounded.dialog}" }
---

# T3 Code — дизайн-система для агента

## Overview

**Применяй этот файл при каждом изменении интерфейса в проекте, где он закреплён.** Перед правкой найди подходящий паттерн ниже и проверь существующие токены и примитивы проекта. Переиспользуй их через соответствующие семантические роли. Для нового интерфейса объяви токены обеих тем в одном месте, затем привяжи к ним компоненты. Новые повторяемые варианты описывай здесь вместе с их назначением и состояниями.

T3 Code — плотное рабочее пространство. Навигация и инструменты занимают ровно столько места, сколько нужно для работы. Основное содержимое ведёт взгляд. Иерархию задают тон поверхности, контраст текста, отступы и тонкие границы. Синий обозначает основное действие и фокус. Визуальный вес каждой группы соответствует её роли в задаче.

Спецификация основана на **T3 Code v0.1.7**, commit `322f6544dfad0a3c8a0c8cbecf2c7f7874b14268`. Палитра описывает стандартный CSS-каскад desktop/web в обеих темах при контрасте по умолчанию. Значения сверены по исходникам и CSS установленной сборки. YAML даёт переносимые значения, рецепты ниже описывают состояния и исключения. Применяй систему к структуре и идентичности своего продукта. [Исходники T3 Code, MIT](https://github.com/pingdotgg/t3code/tree/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268)

## Colors

Сопоставляй одинаковые роли `colors.dark.*` и `colors.light.*` с общими именами CSS-переменных. Значения в `shared` действуют в обеих темах. Подключай полупрозрачные токены поверх нужной поверхности, сохраняя исходные alpha и пространство смешивания.

| Роль | Правило |
| --- | --- |
| Рабочий холст | `background` для основного фона, `foreground` для текста. В тёмной теме рабочий холст чёрный. В светлой фон почти белый. |
| Поднятые поверхности | `card` также задаёт `popover`. В dark `surface-raised` совпадает с `card`, в light это `card` с alpha 20%. Toolbar по умолчанию продолжает фон холста, его контролы используют `popover`. |
| Нейтральная интеракция | `accent` — поверхность hover и открытого триггера. `secondary` и `muted` задают тихую подложку. `muted-foreground` идёт на вторичный текст, placeholder и неактивные иконки. |
| Действие | `primary` с белым текстом для главной кнопки и checked-состояний. `ring` наследует `primary`. `message-action-hover` смешивает 90% `primary` и 10% `background` в sRGB. Ссылки в Markdown используют `info-foreground`, файловые ссылки и чипы контекста оформлены отдельно. |
| Текстовое сообщение и код | `message-surface` выделяет пользовательское сообщение. `code-background` — 90% `card` + 10% `background` в sRGB. Обе поверхности используют основной текст. |
| Статусы | Ошибка — красный, предупреждение — янтарный, успех — изумрудный, информация — синий. Для badge используй `*-foreground` для текста и 8% цвета статуса в light / 16% в dark для фона. `destructive` наследует `error`. |
| Боковая панель | Используй локальные `sidebar-*`. В light текст, граница и поля наследуют общие роли, selected и active получают белую поверхность. В dark локальные `card`/фон — чёрные, граница наследует общий `border`, локальный `input` — 18% белого. |

`sidebar-row-active` в списке чатов выделяет текущий чат, `sidebar-row-selected` — выбор в списке. В dark три подложки строк берутся из локального контрастного foreground с alpha 8%, 11% и 7% для hover, current и selected соответственно. YAML фиксирует их при контрасте по умолчанию. Если проект поддерживает регулировку контраста, пересчитывай производные `--contrast-*` в каждом локальном цветовом контексте, включая sidebar и его порталы. [Каскад цветовых ролей](https://github.com/pingdotgg/t3code/blob/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/index.css)

## Typography

Системный sans в приоритете, Inter Variable — следующий доступный шрифт после системного стека macOS. Базовый root — 16 px. На компактном desktop основной UI-текст 14/20 px. Стандартные кнопки и поля до `sm` используют 16/24 px. Для кнопок и выбранных строк типичен вес 500, для заголовков секций — 600. Заголовки уместны там, где они обозначают смысловую группу или текущий объект.

Подписи и время — 12/16 px, плотные счётчики и метаданные — 11/16 или 10/14 px. Шаги 8 и 7 px зарезервированы под микрометки внутри иконок. Код — mono, обычно 13 px. Для чисел, времени и значений в mono-полях пригодны табличные цифры. На touch размер текста в prompt начинается с 16 px. Размеры оболочки задавай в rem, чтобы интерфейс масштабировался как единое целое. [Настройки шрифтов](https://github.com/pingdotgg/t3code/blob/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/appearanceFonts.ts)

## Layout

Сетка строится на 4 px при root 16 px, с половинным шагом 2 px. Выравнивай границы заголовка, содержимого и управляющих панелей по общим направляющим. Приведённые ниже размеры даны для стандартного root.

| Область | Геометрия и поведение |
| --- | --- |
| Верхняя панель | 52 px, системный Window Controls Overlay использует `max(40px, env(titlebar-area-height, 52px))`. Текст и кнопки выравниваются по одной оси. Titlebar-контрол 28 px, интервал 12 px. |
| Sidebar | Базовая ширина 16rem / 256 px, icon rail 3rem / 48 px. По 8 px для inset и gap. Обычная строка 32 px, внутренний отступ 10 px, иконка 16 px. До `md` навигация открывается в выезжающей панели. |
| Рабочая область | Гаттер 12 px до `sm` и 20 px с `sm`, плюс safe area. Вся доступная ширина для рабочих поверхностей с таблицей, редактором или предпросмотром. |
| Чат | Лента и composer используют одну колонку 46rem / 736 px. Режимы ширины 72rem / 1152 px и 100%. Панель деталей чата 17.5rem / 280 px. |
| Прокрутка | App scrollbar 6 px. У длинной навигации и основного контента свои области прокрутки. Длинные таблицы скроллятся внутри контейнера. |

`sm` — 40rem, `md` — 48rem. На узком экране сначала освобождай место основному содержимому. Второстепенные действия размещай в меню, навигацию и инспектор открывай по запросу. Сохраняй доступное название, фокус и базовую функцию каждого действия. На coarse pointer расширяй область нажатия компактных кнопок до 44×44 px и проверяй соседние зоны на пересечение. [Геометрия оболочки](https://github.com/pingdotgg/t3code/blob/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/index.css)

## Elevation & Depth

Основную работу держи на плоских поверхностях. Группы разделяй отступом и границей 1 px. Стекло уместно у плавающих элементов, где за ними остаётся виден контекст.

| Материал | Рецепт |
| --- | --- |
| Surface glass | `background` 80%, blur 12 px / saturation 1.14 в light, blur 16 px / saturation 1.08 в dark. Непрозрачный fallback — `background`. |
| Dropdown glass | На стеклянную основу из `popover` с alpha 80% добавляется 18% полного `popover` в sRGB. Граница — 10% контрастного foreground. Fallback — непрозрачный `popover`. |
| Menu shadow | Light `0 16px 40px -18px rgb(0 0 0 / 55%)`, dark `0 18px 44px -18px rgb(0 0 0 / 80%)`. |
| Dialog glass | Стекло на `background`. В light граница 10% контрастного foreground, тень `0 24px 64px -24px rgb(0 0 0 / 65%)`. В dark граница white/8%, блик inset 0 1px white/4%, тень `0 24px 72px -20px rgb(0 0 0 / 90%)`. Fallback — `popover`. |
| Dialog backdrop | `background` 60% в light / 64% в dark, blur 4 px. |

Текстура chrome в T3 Code — повторяющееся зерно 256×256 px с opacity .035, встроенное в фон. Если используешь зерно, держи его только на рамке рабочего пространства и проверяй читаемость. Стеклянные и текстурные поверхности сохраняют иерархию и при отключённых эффектах. [Материалы в CSS](https://github.com/pingdotgg/t3code/blob/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/index.css)

## Shapes

8 px — стандартная кнопка, поле и меню. 6 px — компактный контрол и tooltip. 4 px — пункт меню и маленький badge. 12 px — рамка группы. 16 px — диалог, composer и сообщения. Оболочка группы крупнее вложенного контрола. Полное скругление оставляй для свитчей, круглых действий composer и небольших меток, которым нужна форма капсулы.

Контурные иконки Lucide, обычный stroke 1.75, типичный размер 16 px на desktop и 18 px в стандартном touch-контроле. В компактных вариантах 12–14 px. Выравнивай иконку по оптическому центру, второстепенный тон — через `icon-muted`. Кнопкам с одной иконкой дай доступное имя. [Иконки и примитивы](https://github.com/pingdotgg/t3code/tree/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/components/ui)

## Motion & Micro-interaction

Обычная реакция — 150 ms. Диалог — 200 ms, opacity и scale .98 → 1, обратные значения при закрытии. Кнопка при нажатии — scale .97, триггеры popup сохраняют масштаб. Для плавного раскрытия drawer используй `motion.drawer`, для стека toast — `motion.toast`. Анимируй изменение состояния рядом с его причиной и сохраняй позицию popup относительно якоря до окончания выхода.

Учитывай `prefers-reduced-motion`: убирай необязательные scale, translate и циклы, сохраняя видимость состояния и управление. Индикаторы ожидания работают, пока задача действительно выполняется. При смене темы цвета переключаются сразу, без общей анимации всей оболочки.

## Components

Размеры с дробью приведены в порядке **до `sm` / с `sm`**. React-версия T3 Code строится на Base UI, Tailwind и CVA. В другом стеке используй штатный примитив проекта с тем же поведением клавиатуры и фокуса.

| Компонент | Рецепт |
| --- | --- |
| **Button / Icon button** | Default 36/32 px, sm 32/28, xs 28/24, lg 40/36, xl 44/40. Compact 28 px и radius 6 px, micro 20 px и radius 4 px. Icon button квадратный. Обычный gap 8 px. Primary — синяя заливка, белый текст, блик inset white/16% и hover primary/90. Ghost — прозрачная основа до hover, затем `accent`. Outline — граница `input`, в dark фон `input/32` → `input/64`. Focus-visible — кольцо 2 px inset, offset 1 px. Disabled — opacity .64. |
| **Input / Textarea** | У интерактивного поля одна внешняя рамка. Высота Input с рамкой: default 36/32, sm 32/28, compact 30, lg 40/36 px. В dark фон `input/32`. Focus — граница `ring` и inset ring 3 px с alpha 24%. Invalid — граница destructive/36, на фокусе destructive/64 и красное кольцо. Подпись и текст ошибки связаны с полем. |
| **Select / Combobox / Menu** | Trigger в размер соседней кнопки или поля. Menu popup с dropdown glass, radius 8 px, внутренним отступом 4 px, зазором 4 px от якоря и z 130. Ограничивай высоту доступным местом. Пункт от 32/28 px, radius 4 px, внутренний отступ 4 px по вертикали и 8 px по горизонтали. Highlight — `accent`. Текущее значение показывай отдельным признаком выбора. |
| **Checkbox / Radio / Switch** | Checkbox и Radio 18/16 px, пустое поле с `input` border, checked на `primary`. Checkbox квадратный с radius 4 px, Radio круглый. Switch 38×22 / 30×18 px, сдвиг ползунка 150 ms. Для mixed/indeterminate поддерживай собственное состояние и семантику. |
| **Sidebar / Toolbar** | Строки навигации — neutral и локальные фоны, отдельные hover, current, selected, focus. У актуального списка чатов radius 6 px, у общего sidebar-примитива 8 px. Иконку и заголовок выравнивай по общей сетке. Кнопки инструментов держи в одной геометрии, основной клик по вкладке и её закрытие — отдельные действия. |
| **Dialog / Sheet** | Dialog: 32rem max-width, 16 px до края окна, radius 16 px, z 50. Контент прокручивается внутри viewport. Sheet: слой 46 для docked-панели. Модальный сценарий получает заголовок, управление фокусом, Escape где уместно и возврат фокуса после закрытия. |
| **Tooltip / Kbd** | Tooltip: offset 4 px, z 140, radius 6 px, padding 4×8 px, текст 12 px, max-width 320 px. Code-вариант — mono 11 px, max 480 px. Kbd: 20 px высота и min-width, 4 px по бокам, 12 px, подложка foreground/7%. |
| **Command palette** | Диалог с поиском и группами результатов, max-width 36rem, max-height 26.25rem, верхний отступ 10vh на desktop. Внешний и контентный inset 8/16 px. Стрелки перемещают подсветку, Enter запускает команду, Escape закрывает. |
| **Badge / Alert / Toast** | Badge default 22/18 px. Статус сочетает цвет с короткой подписью. Alert живёт рядом с затронутым содержимым. Toast — для краткой обратной связи, dropdown glass, radius 8 px, max-width 360 px, z 100, зазор стека 12 px. |
| **Table / Settings** | Table UI — 12 px, header 40 px, padding ячеек 8 px, горизонтальные разделители. Settings — плоские группы строк, общая рамка и разделители внутри по сценарию. Значения сравниваются по общей колонке. |
| **Chat / Composer** | Основной текст ответа идёт в ленте. Сообщение пользователя использует `message-surface`. Composer выровнен по колонке чата, radius 16 px. Поверхность — `card` в light, `surface-raised` в dark. Граница около black/8% или white/5% соответственно. Контекст и вложения группируются у поля. Круглое действие отправки использует `message-action`. |

Слои в порядке от нижнего к верхнему: sidebar 10 → terminal 45 → sheet 46 → floating preview 47–49 → dialog / palette 50 → media dialog 60 → toast 100 → menu / select / popover 130 → tooltip 140. Портал должен получить контекст темы, нужный уровень и попасть в корректный stacking context. [Примитивы](https://github.com/pingdotgg/t3code/tree/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/components/ui), [Composer и лента](https://github.com/pingdotgg/t3code/tree/322f6544dfad0a3c8a0c8cbecf2c7f7874b14268/apps/web/src/components/chat)

## Do's and Don'ts

- **Собирай экран вокруг действия.** Для настроек используй группы и строки, для редактора — полную рабочую плоскость, для диалога — ограниченную колонку и понятные действия внизу.
- **Сохраняй цветовую экономию.** Синий закреплён за главным действием, выбором контролов и фокусом. Для соседних второстепенных действий используй ghost, secondary или outline.
- **Рисуй смену состояния.** У селекта различаются hover, фокус клавиатуры, подсветка пункта, выбранное значение и открытый trigger. Действия, доступные при наведении, также доступны с клавиатуры и на touch.
- **Подставляй конкретный контент.** Проверяй длинную подпись, путь, перенос строки, пустой список, загрузку, ошибку и disabled. Действие в пустом состоянии предлагает реальный следующий шаг. Placeholder дополняет label.
- **Проверяй готовый интерфейс.** Обе темы на фактическом фоне, широкий и узкий viewport, Tab/Shift+Tab, Enter/Escape где применимо, touch и reduced motion. Ориентир контраста для обычного текста — 4.5:1, для границ и индикаторов, необходимых для распознавания контролов, — 3:1. Отдельно проверяй фокус и ошибки в цветных и стеклянных поверхностях.

## Применение в «Фарватере»

- Объявление администрации использует поверхность карточки, янтарную полоску и контур мегафона. Демонстрационное сообщение помечается меткой «Демо». На телефоне время публикации в МСК располагается под текстом. Скрытое объявление не занимает места.

- На главной посетитель видит дату последнего замера, температуру воды и воздуха и давление в мм рт. ст.. Статус демонстрационных данных показывается по признаку источника. Пропущенное значение получает текст «Нет данных».
- Исходное изображение буя размещается на светлой иллюстрационной подложке в обеих темах. Волны и знак «Фарватера» сохраняют идентичность станции. На узком экране иллюстрация переходит под вводный текст.
- Вода обозначается цветом info, воздух — warning по ассоциации с солнцем. Рядом всегда есть название датчика. Эти цвета серий не выражают оценку безопасности купания.
- Датчик и период графика выбираются независимо. Выбранные кнопки имеют aria-pressed, фокус — видимое кольцо. Подсказка показывает время в МСК и значение выбранной точки. Пропуски разрывают линию графика.
- Первый запуск следует системной теме. Кнопка в шапке изменяет тему сразу и сохраняет выбор в браузере. При запрете локального хранения выбор действует до перезагрузки.

- В заголовках карточек показателей цветная иконка выровнена по центру строки и показана без подложки. Часовое изменение окрашивается в цвет датчика. Линия графика меняется за 220 мс. Плашка датчика перемещается и подстраивается по ширине за 250 мс, плашка периода — за 300 мс. При уменьшенном движении выбор и график обновляются сразу.
